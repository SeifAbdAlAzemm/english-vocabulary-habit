import type { Fraction } from "./contracts";
import { type calculateProgress } from "./calculate";
import "./progress.css";

export function Percentage({ value }: { value: Fraction }) {
  return <>{value.percent === null ? "N/A · Not enough data" : `${value.percent.toFixed(1)}%`} <small>({value.numerator}/{value.denominator})</small></>;
}

export function ProgressSummary({ report }: { report: ReturnType<typeof calculateProgress> }) {
  return <div className="vh-progress-metrics" aria-label="Learning indicators">
    <article className={`card vh-progress-metric`}><h3>Vocabulary coverage</h3><p className="vh-progress-metricValue"><Count name="coverage" value={report.coverage.words} /><small>unique words</small></p><p className="vh-progress-metricNote">Saved learning, including incomplete sessions.<br />Coverage ≠ mastery.</p></article>
    {([{ label: "Day +1 retention", name: "retention1", value: report.retention1 }, { label: "Day +7 retention", name: "retention7", value: report.retention7 }]).map(({ label, name, value }) =>
      <article className={`card vh-progress-metric`} key={name}><h3>{label}</h3><MetricValue name={name} value={value} /><p className="vh-progress-metricNote"><Count name={`${name}-completed`} value={value.completed} />/<Count name={`${name}-due`} value={value.due} /> due tests completed · <Count name={`${name}-late`} value={value.late} /> late</p></article>
    )}
    <article className={`card vh-progress-metric`}><h3>Day +7 production</h3><MetricValue name="production7" value={report.production7} /><p className="vh-progress-metricNote">First accepted AI scores · <Count name="production7-unscored" value={report.production7.unscored} /> unscored{report.production7.mock > 0 && <> · {report.production7.mock} mock excluded</>}</p></article>
    <article className={`card vh-progress-metric`}><h3>Review completion</h3><MetricValue name="reviews" value={report.reviews} /><p className="vh-progress-metricNote"><Count name="reviews-late" value={report.reviews.late} /> late · <Count name="reviews-outstanding" value={report.reviews.outstanding} /> outstanding</p></article>
    <article className={`card vh-progress-metric vh-progress-timeMetric`}><h3>Average active time</h3><dl className="vh-progress-timeRows">{report.time.map(t => <div key={t.type}><dt>{timeLabel(t.type)}</dt><dd><strong data-progress-value={`time-${t.type}`}>{t.averageMinutes === null ? "N/A" : `${t.averageMinutes.toFixed(1)} min`}</strong><span>{t.sessions} completed</span></dd></div>)}</dl><p className="vh-progress-metricNote">Pauses and incomplete sessions excluded.</p></article>
  </div>;
}

type Report = ReturnType<typeof calculateProgress>;
const timeLabel = (type: string) => type === "review" ? "Review-only" : type === "MVD" ? "MVD" : "Learning";
function Count({ name, value }: { name: string; value: number }) { return <span data-progress-value={name}>{value}</span>; }
function MetricValue({ name, value }: { name: string; value: Fraction }) {
  return <p className="vh-progress-metricValue"><strong data-progress-value={`${name}-rate`}>{value.percent === null ? "N/A" : `${value.percent.toFixed(1)}%`}</strong><small data-progress-value={`${name}-sample`}>{value.numerator}/{value.denominator} {value.percent === null ? "· Not enough data" : "eligible tests"}</small></p>;
}
function Sources({ sources }: { sources: Report["production7"]["provenance"] }) {
  return sources.length ? <><p>{sources.length > 1 ? "Mixed sources / versions" : "One source / version"}. First accepted assessments only; AI-based indicators, not independent proof of mastery.</p><ul className="vh-progress-sources">{sources.map((p, i) => <li key={i}><strong>{p.provider} / {p.model}</strong><span>Prompt {p.prompt} · Rubric {p.rubric} · Schema {p.schema}</span></li>)}</ul></> : <p>No eligible accepted AI assessments.</p>;
}
export function ProgressDetails({ report }: { report: Report }) {
  return <>
    <details className={`card vh-progress-disclosure`}><summary>Day 0 practice & initial assessment <span>Separate indicators</span></summary><div className="vh-progress-detailBody"><div className="vh-progress-day0Grid"><div><h3>Checked immediate recall</h3><p data-progress-value="day0-recall"><Percentage value={report.day0.recall} /></p><p>Delayed-session practice: <Count name="day0-delayed" value={report.day0.delayedPractice} />.</p></div><div><h3>First AI production score-2</h3><p data-progress-value="day0-production"><Percentage value={report.day0.production} /></p><p><Count name="day0-unscored" value={report.day0.unscored} /> unscored · <Count name="day0-mock" value={report.day0.mock} /> mock assessments excluded.</p></div></div><p>Day 0 never enters delayed retention or +7 production.</p><details><summary>Day 0 assessment sources</summary><Sources sources={report.day0.provenance} /></details></div></details>
    <details className={`card vh-progress-disclosure`}><summary>Measurement details <span>Counts & eligibility</span></summary><div className="vh-progress-detailBody">
      <h3>Coverage and delayed recall</h3><p>Coverage requires saved meaning, source example and an independent first sentence, even when AI feedback or recall is incomplete. It does not imply mastery or session completion.</p><p>Retention uses correct immutable first recalls / completed eligible milestone recall tests. Day +1 and Day +7 stay separate. Day 0, delayed-session practice, remedial-only and Extra Practice are excluded. No denominator means N/A / Not enough data.</p>
      <h3>Day +7 production</h3><p><Count name="production7-score2" value={report.production7.numerator} /> score-2 · <Count name="production7-other" value={report.production7.otherScored} /> other scored (including zero) · {report.production7.unscored} submitted but unscored · <Count name="production7-missing" value={report.production7.missing} /> missing submissions · <Count name="production7-awaiting" value={report.production7.awaitingCompletion} /> scored but awaiting review check.</p><p><Count name="production7-mock" value={report.production7.mock} /> mock assessments excluded from the official indicator. Only eligible first accepted, scored, completed Day +7 tests enter the denominator. Historical copy-check annotations do not regrade or automatically change eligibility.</p>
      <h3>Scheduled reviews</h3><p><Count name="reviews-completed" value={report.reviews.completed} /> completed · {report.reviews.late} completed late · {report.reviews.outstanding} outstanding (<Count name="reviews-overdue" value={report.reviews.overdue} /> overdue). Each due milestone counts once; future, remedial and extra obligations are excluded. Forgot, missing, late and outstanding remain distinct.</p>
      <h3>Active study time</h3><dl className="vh-progress-timeTotals">{report.time.map(t => <div key={t.type}><dt>{timeLabel(t.type)}</dt><dd><span data-progress-value={`time-${t.type}-sessions`}>{t.sessions}</span> completed sessions · <span data-progress-value={`time-${t.type}-total`}>{t.minutes.toFixed(1)}</span> active minutes{t.unavailable > 0 && <> · {t.unavailable} unavailable</>}</dd></div>)}</dl><p>Average = saved active minutes / eligible completed sessions. Saved intervals exclude pauses and interruptions. Pilot time includes only sessions started within the pilot and completed before cutoff; later eligible completion contributes to ongoing progress.</p>
      <h3>Recorded activity</h3><p>One increment per qualifying local date. Opening the app, callbacks/retries, empty drafts and Finish alone earn none. A partially satisfied MVD predicate does not award a day. Streak runs through today when active, otherwise yesterday; a full missed local day resets it. Stored dates keep their original attribution.</p>
    </div></details>
    <details className={`card vh-progress-disclosure`}><summary>Assessment sources & versions <span>Day +7 provenance</span></summary><div className="vh-progress-detailBody"><Sources sources={report.production7.provenance} /></div></details>
  </>;
}
