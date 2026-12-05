import { addDays, type calculateProgress } from "./calculate";
import "./progress.css";

export function QuantityTable({ report, dates, planned }: { report: ReturnType<typeof calculateProgress>; dates: string[]; planned: number[] }) {
  const weekly = new Map<string, { planned: number; actual: number }>();
  for (const [i, date] of dates.entries()) {
    const week = addDays(date, -new Date(`${date}T12:00:00Z`).getUTCDay());
    const q = weekly.get(week) ?? { planned: 0, actual: 0 };
    q.planned += planned[i]; q.actual += report.coverage.byDate.find(d => d.date === date)?.words ?? 0;
    weekly.set(week, q);
  }
  return <details className={`card vh-progress-disclosure`}><summary>Daily & weekly quantities <span>Plan · selection · coverage</span></summary><div className="vh-progress-detailBody">
    <div className="vh-progress-tableScroll" tabIndex={0} role="region" aria-label="Daily quantities"><table className="vh-progress-quantityTable"><caption>Daily quantities · recorded learning dates</caption><colgroup><col className="vh-progress-dateColumn" /><col /><col /><col /></colgroup><thead><tr><th scope="col">Date</th><th scope="col">Plan</th><th scope="col">Selected</th><th scope="col">Actual</th></tr></thead><tbody>{dates.map((date, i) => <tr key={date}><th scope="row"><time dateTime={date}>{date}</time></th><td>{planned[i]}</td><td>{report.quantities.filter(s => s.date === date && (s.type === "learning" || s.actual > 0)).reduce((sum, s) => sum + s.selected, 0)}</td><td>{report.coverage.byDate.find(d => d.date === date)?.words ?? 0}</td></tr>)}</tbody></table></div>
    <p className="vh-progress-tableNote">Plan is the daily target. Selected is new words chosen in sessions starting that date. Actual is unique saved-word coverage on its recorded learning date.</p>
    <div className="vh-progress-tableScroll" tabIndex={0} role="region" aria-label="Weekly quantities"><table className="vh-progress-quantityTable"><caption>Weekly totals · displayed dates only</caption><thead><tr><th scope="col">Week of</th><th scope="col">Planned</th><th scope="col">Actual</th></tr></thead><tbody>{[...weekly].map(([week, q]) => <tr key={week}><th scope="row"><time dateTime={week}>{week}</time></th><td>{q.planned}</td><td>{q.actual}</td></tr>)}</tbody></table></div>
    <p className="vh-progress-tableNote">MVD and one-off session choices do not change the daily plan. Fixed reports omit mutable draft selections. Upcoming actuals are not failures.</p>
  </div></details>;
}

export function ProgressSessionHistory({ report }: { report: ReturnType<typeof calculateProgress> }) {
  return <details className={`card vh-progress-disclosure`}><summary>Session history <span>Recorded quantities</span></summary><div className="vh-progress-detailBody"><p className="vh-progress-tableNote">Original session dates and plans stay unchanged. Selected quantity and saved actual are separate.</p><div className="vh-progress-tableScroll" tabIndex={0} role="region" aria-label="Session quantity history"><table className="vh-progress-historyTable"><caption>Session planned / selected / actual history</caption><thead><tr><th scope="col">Original date</th><th scope="col">Session</th><th scope="col">Planned</th><th scope="col">Selected</th><th scope="col">Saved</th></tr></thead><tbody>{report.quantities.length ? report.quantities.map(s => <tr key={s.id}><th scope="row"><time dateTime={s.date}>{s.date}</time></th><td><span className="vh-progress-sessionType">{s.type === "review" ? "Review-only" : s.type === "MVD" ? "MVD" : "Learning"}</span><span className="vh-progress-sessionState">{s.status === "closed_incomplete" ? "Closed unfinished" : s.status === "completed" ? "Completed" : s.status === "draft" ? "Draft" : s.status}</span></td><td>{s.planned}</td><td>{s.selected}</td><td>{s.actual}</td></tr>) : <tr><td colSpan={5}>No recorded sessions in this view.</td></tr>}</tbody></table></div><p className="vh-progress-tableNote">On a small screen, scroll the table horizontally to see every column.</p></div></details>;
}
