import { Shell } from "@/components/shell";
import { requireLearner } from "@/lib/supabase/server";
import { isReviewDay, localDate } from "@/lib/model";
import { addDays, calculateProgress } from "@/features/progress/calculate";
import { loadPilotState, loadProgressEvidence } from "@/features/progress/repository";
import { ProgressTimezone } from "@/features/progress/controls";
import { ProgressDashboard } from "@/features/progress/dashboard";

export default async function ProgressPage({ searchParams }: { searchParams: Promise<{ timezone?: string }> }) {
  const { supabase, user } = await requireLearner();
  const requested = (await searchParams).timezone;
  let timezone: string | undefined;
  try { if (typeof requested === "string" && requested.length <= 100) { new Intl.DateTimeFormat("en", { timeZone: requested }).format(); timezone = requested; } } catch { /* The browser supplies its validated calendar below. */ }
  if (!timezone) return <Shell active="progress"><h1>My Progress</h1><ProgressTimezone /></Shell>;
  const now = new Date();
  const today = localDate(now, timezone);
  let state;
  let evidence;
  try {
    state = await loadPilotState(supabase, user.id);
    evidence = await loadProgressEvidence(supabase, user.id, state.schemaAvailable);
  } catch {
    return <Shell active="progress"><h1>My Progress</h1><p role="alert" className="error-message">Progress could not be loaded. Check your connection and database release. No missing evidence has been converted into a zero result.</p></Shell>;
  }
  const overall = calculateProgress(evidence, { throughDate: today, before: now.toISOString() });
  const pilot = state.pilot;
  const ended = !!pilot && now.getTime() >= Date.parse(pilot.cutoff_at);
  const reportDate = pilot ? ended ? pilot.end_date : localDate(now, pilot.reporting_timezone) : null;
  const report = pilot ? calculateProgress(evidence, { fromDate: pilot.start_date, throughDate: reportDate!, before: ended ? pilot.cutoff_at : now.toISOString(), sessionsStartedAtOrAfter: pilot.started_at }) : null;
  const from = pilot?.start_date ?? addDays(today, -13);
  const dates = Array.from({ length: 14 }, (_, i) => addDays(from, i));
  const planned = (date: string) => isReviewDay(date) ? 0 : pilot?.effective_date && date >= pilot.effective_date ? pilot.next_words! : 2;
  return <Shell active="progress"><ProgressDashboard overall={overall} report={report} pilot={pilot} ended={ended}
    today={today} reportDate={reportDate} timezone={timezone} dates={dates} planned={dates.map(planned)}
    ongoingPlanned={Array.from({ length: 14 }, (_, i) => planned(addDays(today, i - 13)))}
    schemaAvailable={state.schemaAvailable} startAvailable={state.startAvailable} /></Shell>;
}
