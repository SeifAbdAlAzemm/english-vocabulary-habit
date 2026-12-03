// Daily Hosted configuration and a narrow adapter to existing Windows DPAPI custody.
// No legacy lookup, credential search, provisioning or provider I/O.
import { readFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import { spawn } from "node:child_process";
import { targetConfiguration } from "../src/lib/supabase/coach-target-config.ts";

export const HOSTED_FIELDS = Object.freeze(["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "COACH_TARGET_MODE", "COACH_TARGET_ID", "COACH_EXPECTED_SUPABASE_URL", "COACH_INSTALLATION_MARKER", "COACH_PILOT_OWNER", "COACH_LIVE_ENABLED", "COACH_CREDENTIAL_MANIFEST"]);
const secrets = ["COACH_SERVER_SERVICE_ROLE_KEY", "OPENROUTER_API_KEY"];
const systemName = /^(PATH|PATHEXT|SystemRoot|SystemDrive|WINDIR|ComSpec|TEMP|TMP|USERPROFILE|LOCALAPPDATA|APPDATA|OS|NUMBER_OF_PROCESSORS|PROCESSOR_ARCHITECTURE)$/i;
const invalid = () => { throw new Error("Hosted daily configuration is unavailable or conflicting."); };
export function systemEnvironment(inherited) { return Object.fromEntries(Object.entries(inherited).filter(([k]) => systemName.test(k))); }
// Use existing system PowerShell 7, rather than Windows PowerShell's separate
// policy/profile or a Codex-bundled shell. Never override execution policy.
export function credentialHost(inherited = process.env) {
  return join(inherited.ProgramW6432 ?? inherited.ProgramFiles ?? `${inherited.SystemDrive ?? "C:"}\\Program Files`, "PowerShell", "7", "pwsh.exe");
}

export function hostedFileConfiguration(text, inherited = {}) {
  if (typeof text !== "string" || text.length > 32768 || inherited.NODE_ENV && inherited.NODE_ENV !== "development" || inherited.NODE_OPTIONS
    || Object.keys(inherited).some(k => /^(TEST_LEARNER_|COACH_(OFFLINE|ADMIN|TEST|DAY7|LEARNING)|VOCABULARY_(RUNTIME_TEST|COMPATIBILITY_BUILD))/.test(k) && inherited[k] !== undefined)
    || secrets.some(k => inherited[k] !== undefined) || inherited.PORT && inherited.PORT !== "3000") invalid();
  const definitions = [...text.matchAll(/^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=/gm)].map(m => m[1]);
  if (new Set(definitions).size !== definitions.length || definitions.some(k => !HOSTED_FIELDS.includes(k))) invalid();
  const values = parseEnv(text);
  if (Object.keys(values).some(k => !HOSTED_FIELDS.includes(k)) || HOSTED_FIELDS.some(k => typeof values[k] !== "string" || !values[k].trim())) invalid();
  if (HOSTED_FIELDS.some(k => inherited[k] !== undefined && inherited[k] !== values[k]) || values.COACH_TARGET_MODE !== "hosted"
    || !/^[0-9a-f-]{36}$/.test(values.COACH_PILOT_OWNER) || !["0", "1"].includes(values.COACH_LIVE_ENABLED)
    || !/^(?:[A-Za-z]:[\\/]|\/)/.test(values.COACH_CREDENTIAL_MANIFEST)) invalid();
  targetConfiguration({ ...values, NODE_ENV: "development", COACH_SERVER_SERVICE_ROLE_KEY: "validation-placeholder" });
  return values;
}

export function applicationCredentials(value, config) {
  if (!value || typeof value !== "object" || Array.isArray(value)
    || Object.keys(value).sort().join(",") !== [...secrets, "owner", "target", "origin", "marker"].sort().join(",")
    || value.owner !== config.COACH_PILOT_OWNER || value.target !== config.COACH_TARGET_ID
    || value.origin !== config.COACH_EXPECTED_SUPABASE_URL || value.marker !== config.COACH_INSTALLATION_MARKER
    || secrets.some(k => typeof value[k] !== "string" || !value[k].trim() || value[k].length > 8192 || /[\s\x00-\x1f]/.test(value[k]))) {
    throw new Error("Encrypted Hosted application credentials are unavailable.");
  }
  return Object.fromEntries(secrets.map(k => [k, value[k]]));
}

export function readEncryptedCredentials(config, inherited = process.env) {
  return new Promise((ok, fail) => {
    const error = () => new Error("Encrypted Hosted application credentials are unavailable.");
    if (process.platform !== "win32") { fail(error()); return; }
    const script = fileURLToPath(new URL("./read-hosted-credentials.ps1", import.meta.url));
    const child = spawn(credentialHost(inherited), ["-NoLogo", "-NoProfile", "-NonInteractive", "-File", script], {
      env: systemEnvironment(inherited), windowsHide: true, stdio: ["pipe", "pipe", "pipe"],
    });
    let output = "", exceeded = false;
    const timer = setTimeout(() => { exceeded = true; child.kill(); }, 10000);
    child.stdout.on("data", chunk => { if (output.length + chunk.length > 32768) { exceeded = true; child.kill(); } else output += chunk; });
    child.stderr.on("data", () => {}); // Never relay PowerShell or decryption diagnostics.
    child.once("error", () => { clearTimeout(timer); fail(error()); });
    child.once("close", code => {
      clearTimeout(timer);
      try { if (code !== 0 || exceeded) throw error(); ok(JSON.parse(output.replace(/^\uFEFF/, ""))); }
      catch { fail(error()); }
    });
    child.stdin.on("error", () => {});
    child.stdin.end(JSON.stringify({ manifest: config.COACH_CREDENTIAL_MANIFEST, owner: config.COACH_PILOT_OWNER,
      target: config.COACH_TARGET_ID, origin: config.COACH_EXPECTED_SUPABASE_URL, marker: config.COACH_INSTALLATION_MARKER }));
  });
}

export async function dailyHostedEnvironment({ root = process.cwd(), inherited = process.env, read = readFile, decrypt = readEncryptedCredentials } = {}) {
  let config;
  try { config = hostedFileConfiguration(await read(resolve(root, ".env.local"), "utf8"), inherited); }
  catch { throw new Error("Hosted daily configuration is unavailable or conflicting."); }
  let credentials;
  try { credentials = applicationCredentials(await decrypt(config, inherited), config); }
  catch { throw new Error("Encrypted Hosted application credentials are unavailable."); }
  const env = { ...systemEnvironment(inherited), ...config, ...credentials, NODE_ENV: "development", __NEXT_PROCESSED_ENV: "true" };
  delete env.COACH_CREDENTIAL_MANIFEST;
  return env;
}
