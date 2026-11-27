export const DEFAULT_DAILY_LIMIT = 20;
export const validDailyLimit = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 1000;
export const UTC_DAY_SQL = "(statement_timestamp() at time zone 'UTC')::date";
export const OPENROUTER_SQL = "(provider like 'openrouter/%' or provider='openrouter')";
export type DailyAllowance = { used: number; limit: number; remaining: number; reset_at: string };
export type Usage = DailyAllowance & { utc_day: string; lifetime: number; successful: number; failed: number; running: number; today_successful: number; today_failed: number };

// Read the same immutable UTC reservation day used by coach_claim. A stale
// running lease is reported as expired without rewriting its historical row.
export function usageReadSQL(day = UTC_DAY_SQL): string {
  return `(select jsonb_build_object('utc_day',(${day})::text,'used',count(*) filter(where budget_date=${day}),
    'lifetime',count(*),'successful',count(*) filter(where status='accepted'),
    'failed',count(*) filter(where status in ('failed','expired','stale') or status='running' and expires_at<=statement_timestamp()),
    'running',count(*) filter(where status='running' and expires_at>statement_timestamp()),
    'today_successful',count(*) filter(where budget_date=${day} and status='accepted'),
    'today_failed',count(*) filter(where budget_date=${day} and (status in ('failed','expired','stale') or status='running' and expires_at<=statement_timestamp())),
    'reset_at',to_char((${day}+1)::timestamp,'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
    from public.coach_calls where ${OPENROUTER_SQL})`;
}
