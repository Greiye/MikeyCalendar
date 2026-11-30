import { addMinutes, format, isToday, startOfDay } from 'date-fns';
import { useEffect, useRef, useState } from 'react';
import type { CalEvent, Calendar } from '../lib/types';
import { isAllDayLike, layoutBars, layoutDay } from '../lib/layout';

interface Props {
  days: Date[];
  events: CalEvent[];
  calendars: Map<string, Calendar>;
  onSlotClick: (start: Date, allDay: boolean) => void;
  onDayOpen: (d: Date) => void;
  onEventClick: (e: CalEvent) => void;
}

const HOUR_PX = 48;
const HOURS = Array.from({ length: 24 }, (_, i) => i);

export function TimeGridView({ days, events, calendars, onSlotClick, onDayOpen, onEventClick }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = 7.5 * HOUR_PX;
  }, []);

  const bars = layoutBars(events.filter(isAllDayLike), days);
  const barRows = bars.reduce((m, s) => Math.max(m, s.row + 1), 0);
  const timed = events.filter((e) => !isAllDayLike(e));
  const cols = `56px repeat(${days.length}, minmax(0, 1fr))`;
  const color = (e: CalEvent) => e.color ?? calendars.get(e.calendarId)?.color;

  return (
    <div className={`tg${days.length === 1 ? ' tg-day' : ''}`}>
      <div className="tg-head" style={{ gridTemplateColumns: cols }}>
        <div className="tg-tz">{format(now, 'O')}</div>
        {days.map((d) => (
          <button key={d.toISOString()} className={`tg-dayhead${isToday(d) ? ' today' : ''}`} onClick={() => onDayOpen(d)}>
            <span className="tg-dow">{format(d, 'EEE')}</span>
            <span className="tg-dom">{format(d, 'd')}</span>
          </button>
        ))}
      </div>
      <div className="tg-allday" style={{ gridTemplateColumns: cols }}>
        <div className="tg-allday-label">all-day</div>
        <div className="tg-allday-lane" style={{ gridColumn: `2 / span ${days.length}`, gridTemplateColumns: `repeat(${days.length}, minmax(0,1fr))`, gridTemplateRows: `repeat(${Math.max(1, barRows)}, var(--bar-h))` }}>
          {days.map((d, i) => (
            <div
              key={d.toISOString()}
              className="tg-allday-cell"
              style={{ gridColumn: i + 1, gridRow: `1 / span ${Math.max(1, barRows)}` }}
              onClick={() => onSlotClick(startOfDay(d), true)}
            />
          ))}
          {bars.map((s) => (
            <button
              key={s.event.id + s.event.calendarId}
              className={`bar${s.continuesBefore ? ' cont-l' : ''}${s.continuesAfter ? ' cont-r' : ''}`}
              style={{ gridColumn: `${s.startCol + 1} / span ${s.span}`, gridRow: s.row + 1, background: color(s.event) }}
              onClick={() => onEventClick(s.event)}
              title={s.event.title}
            >
              {s.event.title}
            </button>
          ))}
        </div>
      </div>
      <div className="tg-scroll" ref={scroller}>
        <div className="tg-grid" style={{ gridTemplateColumns: cols, height: 24 * HOUR_PX }}>
          <div className="tg-gutter">
            {HOURS.map((h) => (
              <div key={h} className="tg-hour-label" style={{ top: h * HOUR_PX }}>
                {h === 0 ? '' : format(new Date(2000, 0, 1, h), 'h a')}
              </div>
            ))}
          </div>
          {days.map((d) => {
            const placed = layoutDay(timed, d);
            return (
              <div
                key={d.toISOString()}
                className="tg-col"
                onClick={(ev) => {
                  const rect = (ev.currentTarget as HTMLDivElement).getBoundingClientRect();
                  const mins = ((ev.clientY - rect.top) / HOUR_PX) * 60;
                  const snapped = Math.floor(mins / 30) * 30;
                  onSlotClick(addMinutes(startOfDay(d), snapped), false);
                }}
              >
                {HOURS.map((h) => (
                  <div key={h} className="tg-line" style={{ top: h * HOUR_PX }} />
                ))}
                {placed.map((p) => {
                  const short = p.height < 45;
                  return (
                    <button
                      key={p.event.id + p.event.calendarId}
                      className={`tg-event${short ? ' short' : ''}`}
                      style={{
                        top: (p.top / 60) * HOUR_PX,
                        height: (p.height / 60) * HOUR_PX - 2,
                        left: `calc(${(p.col / p.cols) * 100}% + 2px)`,
                        width: `calc(${(1 / p.cols) * 100}% - 4px)`,
                        ['--ev' as string]: color(p.event),
                      }}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        onEventClick(p.event);
                      }}
                    >
                      <span className="tg-event-title">{p.event.title}</span>
                      <span className="tg-event-time">
                        {format(p.event.start, 'h:mm')}–{format(p.event.end, 'h:mm a')}
                      </span>
                      {!short && p.event.location && <span className="tg-event-loc">{p.event.location}</span>}
                    </button>
                  );
                })}
                {isToday(d) && (
                  <div
                    className="tg-now"
                    style={{ top: ((now.getTime() - startOfDay(now).getTime()) / 3_600_000) * HOUR_PX }}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
