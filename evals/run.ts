import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { runOfflineEvaluation } from "./harness.ts";

const args = process.argv.slice(2);
if (args.includes("--real")) {
  console.error("Real-model evaluation is not configured or authorized. Approve the adapter, model, limits, allowance and reviewer separately.");
  process.exitCode = 2;
} else if (args.length && !(args.length === 2 && args[0] === "--out")) {
  console.error("Usage: npm run eval:offline -- [--out REPORT_PATH]");
  process.exitCode = 2;
} else {
  const report = await runOfflineEvaluation();
  const serialized = `${JSON.stringify(report, null, 2)}\n`;
  if (args[0] === "--out") {
    const destination = resolve(args[1]);
    await mkdir(dirname(destination), { recursive: true });
    await writeFile(destination, serialized, { encoding: "utf8" });
    console.log(`Offline software contracts: ${report.software_contract.passed}/${report.software_contract.cases} passed. Educational model quality: NOT RUN. Labels: ${report.labels.provisional} provisional synthetic cases.`);
  } else process.stdout.write(serialized);
  if (report.software_contract.failed) process.exitCode = 1;
}
