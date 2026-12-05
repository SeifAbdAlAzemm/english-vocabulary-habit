import "./progress.css";

const dateLabel = (date: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en", { timeZone: "UTC", ...options }).format(new Date(`${date}T12:00:00Z`));

export function ActivityCalendar({ dates, activeDates, today, throughDate }: { dates: string[]; activeDates: string[]; today: string; throughDate: string }) {
  const leading = dates.length ? new Date(`${dates[0]}T12:00:00Z`).getUTCDay() : 0;
  return <div className="vh-progress-calendarBlock">
    <p className="vh-progress-calendarRange">{dates.length > 0 && <>{dateLabel(dates[0], { month: "short", day: "numeric" })} – {dateLabel(dates[dates.length - 1], { month: "short", day: "numeric", year: "numeric" })}</>}</p>
    <div className="vh-progress-calendar" role="group" aria-label="Active-day calendar">
      {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(day => <span className="vh-progress-weekday" aria-hidden="true" key={day}>{day}</span>)}
      {Array.from({ length: leading }, (_, i) => <span aria-hidden="true" key={`blank-${i}`} />)}
      {dates.map(date => {
        const recorded = activeDates.includes(date), current = date === today, upcoming = date > throughDate;
        const state = recorded ? "Recorded activity" : upcoming ? "Upcoming" : "No recorded activity";
        return <div key={date} className={`vh-progress-calendarDay ${recorded ? "vh-progress-recorded" : ""} ${current ? "vh-progress-today" : ""} ${upcoming ? "vh-progress-upcoming" : ""}`} aria-current={current ? "date" : undefined} aria-label={`${dateLabel(date, { dateStyle: "long" })}: ${state}${current ? "; Today" : ""}`} title={`${date}: ${state}${current ? " · Today" : ""}`}>
          <time dateTime={date}>{Number(date.slice(-2))}</time><span aria-hidden="true">{recorded ? "●" : upcoming ? "·" : "—"}</span>
        </div>;
      })}
    </div>
    <ul className="vh-progress-legend" aria-label="Calendar legend"><li><i className="vh-progress-recordedKey" />Recorded activity</li><li><i />No recorded activity</li><li><i className="vh-progress-todayKey" />Today</li></ul>
    <p className="vh-progress-calendarHint">No recorded activity is not proof of inactivity. Historical evidence may be incomplete.</p>
  </div>;
}
