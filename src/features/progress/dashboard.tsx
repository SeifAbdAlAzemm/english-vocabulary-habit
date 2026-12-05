import type { LearningPilot } from "./contracts";
import { addDays, fraction, type calculateProgress } from "./calculate";
import { ActivityCalendar } from "./calendar";
import { PilotControls, ProgressTimezone } from "./controls";
import { QuantityTable, ProgressSessionHistory } from "./quantities";
import { Percentage, ProgressSummary, ProgressDetails } from "./summary";
import "./progress.css";

type Report = ReturnType<typeof calculateProgress>;
export type ProgressDashboardProps = {
  overall: Report; report: Report | null; pilot: LearningPilot | null; ended: boolean;
  today: string; reportDate: string | null; timezone: string; dates: string[];
  planned: number[]; ongoingPlanned: number[]; schemaAvailable: boolean; startAvailable: boolean;
};

function ActivityPanel({ report, dates, today, throughDate, pilot }: { report: Report; dates: string[]; today: string; throughDate: string; pilot: boolean }) {
  return <aside className={`card vh-progress-activity`} aria-label="Recorded learning activity"><div className="vh-progress-activityHeading"><h3>Recorded activity</h3><span className="vh-progress-activityLabel">{pilot ? "Pilot window" : "Recent calendar"}</span></div>
    <div className="vh-progress-activityNumbers"><div><strong data-progress-value="activity-streak">{report.activity.streak}</strong><span>day streak<br />from dated evidence</span></div><div><strong data-progress-value="activity-days">{report.activity.days}</strong><span>recorded active dates<br />{pilot ? "within the pilot" : "overall"}</span></div></div>
    <ActivityCalendar dates={dates} activeDates={report.activity.dates} today={today} throughDate={throughDate} />
    {pilot && <p className="vh-progress-consistency">Consistency: <Percentage value={fraction(report.activity.days, 14)} /> <span>Target 12/14 days</span></p>}
    {report.activity.undatedLearning > 0 && <p className="vh-progress-evidenceNotice"><strong>{report.activity.undatedLearning} historical word records have no actual-action date/timezone.</strong> Their learning dates count toward coverage. No missing dates are reconstructed; calendar and streak use available dated evidence.</p>}
  </aside>;
}

export function ProgressDashboard(props: ProgressDashboardProps) {
  const { overall, report, pilot, ended, today, reportDate, timezone, dates, planned, ongoingPlanned, schemaAvailable, startAvailable } = props;
  const primary = report ?? overall;
  const ongoingDates = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
  return <div className="vh-progress-page">
    <div className={`page-heading vh-progress-heading`}><div><span className="eyebrow">YOUR LEARNING, IN VIEW</span><h1>My Progress</h1><p className="muted">{pilot ? "Your pilot results and continuing learning, kept distinct." : "Development Preview — available learning records, before the genuine pilot."}</p><ProgressTimezone timezone={timezone} /></div><span className="pill">{pilot ? ended ? "Pilot ended" : "Pilot active" : "Development Preview"}</span></div>

    {!pilot ? <section className={`card vh-progress-pilotBanner`} aria-label="Pilot status"><div><span className="eyebrow">14-DAY PILOT</span><h2>Pilot not started</h2>{!schemaAvailable && <details className="vh-progress-previewRequirements"><summary>About this preview</summary><p className="vh-progress-schemaNote">Read-only preview uses the existing schema. Pilot and plan persistence await the separately approved Slice 04 migration release.</p></details>}</div><PilotControls pilot={null} enabled={startAvailable} timezone={timezone} report={null} ended={false} /></section>
      : <section className={`card vh-progress-pilotBanner`} aria-label="Pilot status"><div><span className="eyebrow">{ended ? "FIXED THROUGH DAY 14" : "14 CONSECUTIVE LOCAL DAYS"}</span><h2>{pilot.start_date} – {pilot.end_date}</h2><p>{pilot.reporting_timezone} (pinned) · Target {pilot.target_words} / actual {report!.coverage.words} words. {ended ? "Later evidence contributes to ongoing progress." : "Missed days do not extend the pilot."}</p></div>{!ended && <PilotControls pilot={pilot} enabled={startAvailable} timezone={timezone} report={report} ended={false} />}</section>}

    <section id="pilot-report" className="vh-progress-reportSection" aria-label={pilot ? "Pilot report" : "Development progress"}>
      <div className="vh-progress-sectionHeading"><h2>{pilot ? ended ? "Fixed Day 14 report" : "Pilot so far" : "Learning indicators"}</h2><span>{pilot ? `Through ${reportDate}` : `Through ${today}`}</span></div>
      {!pilot && <p className="vh-progress-previewNote">Pilot consistency: N/A · no genuine window. Coverage and AI indicators do not establish mastery.</p>}
      <div className="vh-progress-dashboard"><ProgressSummary report={primary} /><ActivityPanel report={primary} dates={dates} today={today} throughDate={reportDate ?? today} pilot={!!pilot} /></div>
      <div className="vh-progress-detailsGrid"><QuantityTable report={primary} dates={dates} planned={planned} /><ProgressDetails report={primary} />{!pilot && <ProgressSessionHistory report={overall} />}</div>
    </section>

    {pilot && ended && <details className={`card vh-progress-disclosure vh-progress-evaluation`}><summary>Pilot evaluation & plan choice <span>Explicit choice only</span></summary><div className="vh-progress-detailBody"><PilotControls pilot={pilot} enabled={startAvailable} timezone={timezone} report={report} ended={ended} /></div></details>}
    {pilot && <details id="ongoing-progress" className={`card vh-progress-disclosure vh-progress-ongoing`}><summary>Ongoing overall progress <span>Through {today} · continues after Day 14</span></summary><div className="vh-progress-detailBody"><p>Eligible later completions and assessments contribute here without changing the fixed pilot report.</p><div className="vh-progress-dashboard"><ProgressSummary report={overall} /><ActivityPanel report={overall} dates={ongoingDates} today={today} throughDate={today} pilot={false} /></div><div className="vh-progress-detailsGrid"><QuantityTable report={overall} dates={ongoingDates} planned={ongoingPlanned} /><ProgressDetails report={overall} /><ProgressSessionHistory report={overall} /></div></div></details>}
  </div>;
}
