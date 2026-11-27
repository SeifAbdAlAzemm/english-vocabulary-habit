// Internal local-only capability, shared by the CLI and server-only Admin DAL.
// No caller-supplied host, database, role, executable or shell command is accepted.
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
const execute = promisify(execFile);
export async function localSql(input, testContainer, configurationWrite = false) {
  const container = testContainer ?? "supabase_db_english-vocabulary-habit";
  if (testContainer && (!/^supabase_db_coach-m4-[a-f0-9]{24}$/.test(container)
    || !/^coach_m4_[a-f0-9]{32}$/.test(process.env.COACH_OFFLINE_FIXTURE_ID ?? "") || process.env.NODE_ENV === "production")) throw new Error("Invalid disposable database target");
  const endpoint = (await execute("docker", ["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"], { windowsHide: true, timeout: 10000 })).stdout.trim();
  if (!endpoint.startsWith("npipe:") && endpoint !== "unix:///var/run/docker.sock") throw new Error("Only local Docker is allowed");
  const identity = (await execute("docker", ["inspect", "--format", '{{.Name}}|{{(index (index .NetworkSettings.Ports "5432/tcp") 0).HostPort}}', container], {windowsHide:true,timeout:10000})).stdout.trim();
  const [name,port] = identity.split("|");
  if (name !== `/${container}` || !/^\d+$/.test(port) || (testContainer ? port === "54322" : port !== "54322")) throw new Error("Local database identity does not match the approved target");
  return new Promise((ok, fail) => {
    // Supabase's postgres login cannot ALTER DATABASE custom parameters. Use
    // its existing local administrative role only for authorized config writes;
    // never grant this capability to authenticated or service_role.
    const child = spawn("docker", ["exec", "-i", container, "psql", "-XAtq", "-v", "ON_ERROR_STOP=1", "-U", configurationWrite ? "supabase_admin" : "postgres", "-d", "postgres"], { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
    let output = "", errors = "";
    const timer = setTimeout(() => { child.kill(); fail(new Error("Local configuration operation timed out")); }, 30000);
    child.stdout.on("data", d => { output += d; }); child.stderr.on("data", d => { errors += d; });
    child.on("error", () => { clearTimeout(timer); fail(new Error("Local configuration storage unavailable")); });
    child.on("exit", code => { clearTimeout(timer); if (code === 0) ok(output.trim());
      else fail(new Error(errors.includes("CONFIG_BUSY") ? "Finish pending feedback and wait for active requests before switching models."
        : errors.includes("CONFIG_STALE") ? "Configuration changed in another tab. Refresh before saving."
        : errors.includes("CONFIG_DISABLED") ? "The database emergency disable is set. Configuration was not changed."
        : "Local configuration operation failed; no partial save was accepted.")); });
    child.stdin.end("set statement_timeout='20s';\n" + input);
  });
}
