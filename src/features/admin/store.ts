import "server-only";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { localSql } from "../../lib/local-postgres.mjs";
import { administratorAllowed } from "./authorization.ts";
import { INITIAL_CONFIGURATION, settingReadSQL, configurationSaveSQL, type SavedConfiguration } from "./configuration.ts";
import { validRoute, type RouteSelection } from "../coach/route-selection.ts";
import { DEFAULT_DAILY_LIMIT, usageReadSQL, validDailyLimit, type Usage, type DailyAllowance } from "./usage.ts";

function query(owner: string, text: string, write = false): Promise<string> {
  if (!administratorAllowed(owner)) throw new Error("Administrator access required.");
  return localSql(text, process.env.COACH_ADMIN_TEST_CONTAINER, write);
}
export type AdminState = { configuration: SavedConfiguration; usage: Usage; pending: number; active: number };
export async function readAdminState(owner: string): Promise<AdminState> {
  const result = JSON.parse(await query(owner, `select jsonb_build_object('configuration',${settingReadSQL},
    'usage',${usageReadSQL()},
    'active',(select count(*) from public.coach_calls where status='running' and expires_at>clock_timestamp()),
    'pending',(select count(*) from public.coach_workflows where purpose='day0' and evaluation_call_id is not null and correction_call_id is null));`));
  const configuration: SavedConfiguration = result.configuration ?? INITIAL_CONFIGURATION;
  const limit = configuration.daily_request_limit === undefined ? DEFAULT_DAILY_LIMIT : configuration.daily_request_limit;
  if (!validRoute(configuration.route) || !validDailyLimit(limit) || !Number.isInteger(result.usage.used)) throw new Error("Invalid stored configuration");
  return { configuration: { ...configuration, daily_request_limit: limit }, usage: { ...result.usage, limit, remaining: Math.max(0,limit-result.usage.used) }, pending: result.pending, active: result.active };
}
export async function dailyAllowance(owner: string): Promise<DailyAllowance> {
  const {usage} = await readAdminState(owner);
  return {used:usage.used,limit:usage.limit,remaining:usage.remaining,reset_at:usage.reset_at};
}
export async function activeRoute(owner: string): Promise<RouteSelection> { return (await readAdminState(owner)).configuration.route; }
export async function saveAdminState(owner: string, revision: string, route: RouteSelection, dailyLimit: number): Promise<AdminState> {
  if (existsSync(".env.pilot.disabled")) throw new Error("The emergency disable is set. Configuration was not changed.");
  const marker = process.env.COACH_FREE_PILOT_ID ?? process.env.COACH_OFFLINE_FIXTURE_ID ?? "";
  const next: SavedConfiguration = { revision: randomUUID(), route, updated_at: new Date().toISOString(), daily_request_limit: dailyLimit };
  await query(owner, configurationSaveSQL(owner, marker, revision, next), true);
  return readAdminState(owner);
}
