import { format, isSameDay, isSameMonth, isToday } from 'date-fns';
import type { CalEvent, Calendar } from '../lib/types';
import { isAllDayLike, layoutBars } from '../lib/layout';

interface Props {
  date: Date;
  days: Date[];
  events: CalEvent[];
  calendars: Map<string, Calendar>;
  onDayClick: (d: Date) => void;
  onDayOpen: (d: Date) => void;
  onEventClick: (e: CalEvent) => void;
}

const MAX_ROWS = 3;

export function MonthView({ date, days, events, calendars, onDayClick, onDayOpen, onEventClick }: Props) {
  const weeks: Date[][] = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
  const bars = events.filter(isAllDayLike);
  const timed = events.filter((e) => !isAllDayLike(e)).sort((a, b) => a.start.getTime() - b.start.getTime());

  return (
    <div className="month" role="grid" aria-label={format(date, 'MMMM yyyy')}>
      <div className="month-head" role="row">
        {weeks[0].map((d) => (
          <div key={d.toISOString()} role="columnheader" className="month-dow">
            {format(d, 'EEE')}
          </div>
        ))}
      </div>
      <div className="month-body" style={{ gridTemplateRows: `repeat(${weeks.length}, 1fr)` }}>
        {weeks.map((week) => {
          const segs = layoutBars(bars, week);
          const barRowsPerDay = week.map((_, i) =>
            segs.filter((s) => i >= s.startCol && i < s.startCol + s.span).reduce((m, s) => Math.max(m, s.row + 1), 0),
          );
          return (
            <div className="month-week" role="row" key={week[0].toISOString()}>
              {week.map((d, i) => {
                const dayTimed = timed.filter((e) => isSameDay(e.start, d));
                const usedRows = Math.min(barRowsPerDay[i], MAX_ROWS);
                const slots = Math.max(0, MAX_ROWS - usedRows);
                const hiddenBars = segs.filter(
                  (s) => s.row >= MAX_ROWS && i >= s.startCol && i < s.startCol + s.span,
                ).length;
                const shown = dayTimed.slice(0, slots);
                const more = dayTimed.length - shown.length + hiddenBars;
                return (
                  <div
                    key={d.toISOString()}
                    role="gridcell"
                    className={`month-cell${isSameMonth(d, date) ? '' : ' muted'}${isToday(d) ? ' today' : ''}`}
                    onClick={() => onDayClick(d)}
                  >
                    <button
                      className="month-date"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        onDayOpen(d);
                      }}
                      aria-label={format(d, 'EEEE, MMMM d')}
                    >
                      {format(d, 'd') === '1' ? format(d, 'MMM d') : format(d, 'd')}
                    </button>
                    <div className="month-spacer" style={{ height: `calc(${usedRows} * var(--bar-h))` }} />
                    {shown.map((e) => (
                      <button
                        key={e.id + e.calendarId}
                        className="month-chip"
                        onClick={(ev) => {
                          ev.stopPropagation();
                          onEventClick(e);
                        }}
                      >
                        <span className="dot" style={{ background: e.color ?? calendars.get(e.calendarId)?.color }} />
                        <span className="chip-time">{format(e.start, 'h:mmaaaaa')}</span>
                        <span className="chip-title">{e.title}</span>
                      </button>
                    ))}
                    {more > 0 && (
                      <button
                        className="month-more"
                        onClick={(ev) => {
                          ev.stopPropagation();
                          onDayOpen(d);
                        }}
                      >
                        {more} more
                      </button>
                    )}
                  </div>
                );
              })}
              <div className="month-bars">
                {segs
                  .filter((s) => s.row < MAX_ROWS)
                  .map((s) => (
                    <button
                      key={s.event.id + s.event.calendarId}
                      className={`bar${s.continuesBefore ? ' cont-l' : ''}${s.continuesAfter ? ' cont-r' : ''}`}
                      style={{
                        gridColumn: `${s.startCol + 1} / span ${s.span}`,
                        gridRow: s.row + 1,
                        background: s.event.color ?? calendars.get(s.event.calendarId)?.color,
                      }}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        onEventClick(s.event);
                      }}
                      title={s.event.title}
                    >
                      {!s.event.allDay && <span className="chip-time">{format(s.event.start, 'h:mmaaaaa')}</span>}
                      {s.event.title}
                    </button>
                  ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
