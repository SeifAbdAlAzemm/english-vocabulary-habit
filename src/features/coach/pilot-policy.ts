import { PILOT, FREE_PILOT } from "./pilot-config.ts";
import { PROMPT_VERSIONS, VERSIONS } from "./engine/config.ts";

// Administrator-only local configuration, not a deployment migration. The fixed
// date and lifetime ledger checks survive server restarts and UTC rollover.
export function pilotPolicySQL(owner: string, id: string, date: string, enabled = true): string {
  if (!/^[0-9a-f-]{36}$/.test(owner) || !/^pilot_[0-9a-f]{32}$/.test(id) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Invalid pilot identity");
  const cfg = JSON.stringify({ ...PILOT, enabled, approved: true, mode: "live", fixture_id: id, owner_id: owner, activation_date: date,
    engine_version: VERSIONS.engine, prompt_versions: PROMPT_VERSIONS, rubric_version: VERSIONS.rubric, schema_version: VERSIONS.schema }).replaceAll("'", "''");
  return `create or replace function coach_private.policy() returns jsonb language sql stable set search_path='' as $$
    select '${cfg}'::jsonb || jsonb_build_object('enabled', ${enabled ? "true" : "false"}
      and current_database()='postgres'
      and (statement_timestamp() at time zone 'UTC')::date='${date}'::date
      and (select count(*) from auth.users)=1
      and exists(select 1 from auth.users where id='${owner}'::uuid)
      and (select count(*) from public.coach_calls where mode='live') < ${PILOT.max_calls}
      and (select coalesce(sum(reserved_cost),0) from public.coach_calls where mode='live') + ${PILOT.reserve_cost} <= ${PILOT.daily_spend});
  $$;`;
}

export function freePilotPolicySQL(owner: string, id: string, enabled = true): string {
  if (!/^[0-9a-f-]{36}$/.test(owner) || !/^orfree_[0-9a-f]{32}$/.test(id)) throw new Error("Invalid free pilot identity");
  const cfg = JSON.stringify({ ...FREE_PILOT, enabled, approved: true, mode: "live", fixture_id: id, owner_id: owner,
    engine_version: VERSIONS.engine, prompt_versions: PROMPT_VERSIONS, rubric_version: VERSIONS.rubric, schema_version: VERSIONS.schema }).replaceAll("'", "''");
  // The existing claim obtains this policy BEFORE its own owner lock. Acquire
  // the SAME transaction lock here before reading the lifetime ledger. VOLATILE
  // ensures fresh read-committed visibility after waiting. The claim's existing
  // physical writes still fence stale repeatable-read/serializable snapshots.
  // No table, RPC signature, grant, trigger or historical evidence is changed.
  return `create or replace function coach_private.policy() returns jsonb language plpgsql volatile set search_path='' as $$
  declare n integer;
  begin
    perform pg_advisory_xact_lock(hashtextextended('${owner}'::text,3));
    select count(*) into n from public.coach_calls where provider='${FREE_PILOT.provider}';
    return '${cfg}'::jsonb || jsonb_build_object('enabled', ${enabled ? "true" : "false"}
      and current_database()='postgres' and n<${FREE_PILOT.max_calls}
      and (select count(*) from auth.users)=1 and exists(select 1 from auth.users where id='${owner}'::uuid));
  end $$;`;
}
