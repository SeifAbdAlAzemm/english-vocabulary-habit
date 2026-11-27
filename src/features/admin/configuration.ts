import { FREE_PILOT } from "../coach/pilot-config.ts";
import { VERSIONS, PROMPT_VERSIONS } from "../coach/engine/config.ts";
import { validRoute, type RouteSelection } from "../coach/route-selection.ts";
import { DEFAULT_DAILY_LIMIT, OPENROUTER_SQL, UTC_DAY_SQL, validDailyLimit } from "./usage.ts";

export const CONFIG_SETTING = "vocabulary.coach_route";
export const INITIAL_ROUTE: RouteSelection = { model: FREE_PILOT.model, provider: FREE_PILOT.provider,
  providerSlug: FREE_PILOT.providerSlug, upstream: FREE_PILOT.upstream, privacy: { category: "retention_unknown",
    policy_url: "https://intl.cloud.baidu.com/en/doc/Agreements/s/Plr0fi68q-intl-en", terms_url: "https://intl.cloud.baidu.com/en/doc/Agreements/s/bmesahnjh-intl-en" } };
export type SavedConfiguration = { revision: string; route: RouteSelection; updated_at: string | null; daily_request_limit?: number };
export const INITIAL_CONFIGURATION: SavedConfiguration = { revision: "initial", route: INITIAL_ROUTE, updated_at: null };
export const settingReadSQL = `(select substring(v from ${CONFIG_SETTING.length + 2})::jsonb from pg_catalog.pg_db_role_setting s
  cross join lateral unnest(s.setconfig) v where s.setdatabase=(select oid from pg_catalog.pg_database where datname=current_database())
  and s.setrole=0 and split_part(v,'=',1)='${CONFIG_SETTING}')`;
const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;
export function dynamicPolicySQL(owner: string, marker: string, enabled = true): string {
  if (!/^[0-9a-f-]{36}$/.test(owner) || !/^(orfree_|coach_m4_)[0-9a-f]{32}$/.test(marker)) throw new Error("Invalid owner configuration");
  const base = JSON.stringify({ ...FREE_PILOT, approved: true, mode: "live", fixture_id: marker, owner_id: owner, admin_config_version: 2, admin_disabled: !enabled,
    engine_version: VERSIONS.engine, prompt_versions: PROMPT_VERSIONS, rubric_version: VERSIONS.rubric, schema_version: VERSIONS.schema });
  return `create or replace function coach_private.policy() returns jsonb language plpgsql volatile set search_path='' as $$
  declare cfg jsonb; other_calls integer; spent numeric; daily_limit integer;
  begin
    perform pg_advisory_xact_lock(hashtextextended('${owner}'::text,3));
    cfg:=${settingReadSQL};
    daily_limit:=case when cfg ? 'daily_request_limit' then (cfg->>'daily_request_limit')::integer else ${DEFAULT_DAILY_LIMIT} end;
    -- The accepted RPC checks ALL providers for the UTC day. Offset only
    -- already-reserved non-OpenRouter calls/cost, without changing their ledger
    -- or permitting a new monetary reservation (reserve_cost remains zero).
    select count(*) filter(where not ${OPENROUTER_SQL}),coalesce(sum(reserved_cost),0) into other_calls,spent
      from public.coach_calls where user_id='${owner}'::uuid and budget_date=${UTC_DAY_SQL};
    return ${literal(base)}::jsonb || jsonb_build_object('model',cfg->'route'->>'model','provider',cfg->'route'->>'provider',
      'providerSlug',cfg->'route'->>'providerSlug','upstream',cfg->'route'->>'upstream',
      'daily_request_limit',daily_limit,'max_calls',daily_limit+other_calls,'daily_spend',spent,'enabled',${enabled ? "true" : "false"}
      and cfg is not null and daily_limit between 0 and 1000 and current_database()='postgres' and (select count(*) from auth.users)=1
      and exists(select 1 from auth.users where id='${owner}'::uuid));
  end $$;`;
}
export function configurationSaveSQL(owner: string, marker: string, expected: string, next: SavedConfiguration): string {
  if (!validRoute(next.route) || next.revision.length > 100 || (next.daily_request_limit !== undefined && !validDailyLimit(next.daily_request_limit)) || !/^(initial|[0-9a-f-]{36})$/.test(expected)) throw new Error("Invalid configuration");
  const previous = expected === "initial" ? "null" : literal(expected);
  return `begin;
    select pg_advisory_xact_lock(hashtextextended(${literal(owner)},3));
    update public.coach_workflows set revision=revision where user_id=${literal(owner)}::uuid;
    do $guard$ declare old jsonb; p jsonb; begin
      old:=${settingReadSQL};
      p:=coach_private.policy();
      if coalesce((p->>'admin_disabled')::boolean,false) or exists(select 1 from pg_catalog.pg_proc
        where oid='coach_private.policy()'::regprocedure and prosrc like '%''enabled'', false%') then raise exception 'CONFIG_DISABLED'; end if;
      if (old->>'revision') is distinct from ${previous} then raise exception 'CONFIG_STALE'; end if;
      if exists(select 1 from public.coach_calls where user_id=${literal(owner)}::uuid and status='running' and expires_at>clock_timestamp())
        or exists(select 1 from public.coach_workflows w join public.coach_calls e on e.id=w.evaluation_call_id
          where w.user_id=${literal(owner)}::uuid and w.purpose='day0' and w.correction_call_id is null
          and (e.model<>${literal(next.route.model)} or e.provider<>${literal(next.route.provider)}))
        then raise exception 'CONFIG_BUSY'; end if;
    end $guard$;
    alter database postgres set ${CONFIG_SETTING} to ${literal(JSON.stringify(next))};
    ${dynamicPolicySQL(owner, marker)}
    commit;`;
}
