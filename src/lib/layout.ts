import { addDays, differenceInCalendarDays, endOfMonth, endOfWeek, isSameDay, max, min, startOfDay, startOfMonth, startOfWeek } from 'date-fns';
import type { CalEvent, ViewMode } from './types';

export const WEEK_START = 0 as const; // Sunday

export function visibleRange(view: ViewMode, date: Date): { from: Date; to: Date; days: Date[] } {
  let from: Date;
  let to: Date;
  if (view === 'month') {
    from = startOfWeek(startOfMonth(date), { weekStartsOn: WEEK_START });
    const last = endOfWeek(endOfMonth(date), { weekStartsOn: WEEK_START });
    // Always 6 rows for a stable grid.
    to = addDays(from, 42);
    if (to < last) to = addDays(startOfDay(last), 1);
  } else if (view === 'week') {
    from = startOfWeek(date, { weekStartsOn: WEEK_START });
    to = addDays(from, 7);
  } else {
    from = startOfDay(date);
    to = addDays(from, 1);
  }
  const days: Date[] = [];
  for (let d = from; d < to; d = addDays(d, 1)) days.push(d);
  return { from, to, days };
}

/** Events that span a whole day or more render in the all-day lane. */
export function isAllDayLike(e: CalEvent) {
  return e.allDay || differenceInCalendarDays(e.end, e.start) >= 1 && e.end.getTime() - e.start.getTime() >= 86_400_000;
}

export interface Segment {
  event: CalEvent;
  startCol: number;
  span: number;
  row: number;
  continuesBefore: boolean;
  continuesAfter: boolean;
}

/** Lay out multi-day / all-day bars across a row of days, packing into rows. */
export function layoutBars(events: CalEvent[], days: Date[]): Segment[] {
  const rowStart = days[0];
  const rowEnd = addDays(days[days.length - 1], 1);
  const segs = events
    .filter((e) => e.start < rowEnd && e.end > rowStart)
    .sort((a, b) => a.start.getTime() - b.start.getTime() || b.end.getTime() - a.end.getTime())
    .map((e) => {
      const s = max([startOfDay(e.start), rowStart]);
      // Exclusive end; a timed event ending at 00:00 doesn't occupy that day.
      const lastDay = startOfDay(new Date(e.end.getTime() - 1));
      const eDay = min([lastDay, addDays(rowEnd, -1)]);
      const startCol = differenceInCalendarDays(s, rowStart);
      return {
        event: e,
        startCol,
        span: Math.max(1, differenceInCalendarDays(eDay, s) + 1),
        row: 0,
        continuesBefore: e.start < rowStart,
        continuesAfter: e.end > rowEnd,
      };
    });
  const occupied: boolean[][] = [];
  for (const seg of segs) {
    let r = 0;
    for (;;) {
      occupied[r] ??= [];
      let free = true;
      for (let c = seg.startCol; c < seg.startCol + seg.span; c++) if (occupied[r][c]) free = false;
      if (free) break;
      r++;
    }
    seg.row = r;
    for (let c = seg.startCol; c < seg.startCol + seg.span; c++) occupied[r][c] = true;
  }
  return segs;
}

export interface Placed {
  event: CalEvent;
  top: number; // minutes from midnight
  height: number; // minutes
  col: number;
  cols: number;
}

/** Lay out timed events within a single day column, side by side when they overlap. */
export function layoutDay(events: CalEvent[], day: Date): Placed[] {
  const dayStart = startOfDay(day);
  const dayEnd = addDays(dayStart, 1);
  const items = events
    .filter((e) => e.start < dayEnd && e.end > dayStart && (isSameDay(e.start, day) || e.start < dayStart))
    .map((e) => {
      const s = max([e.start, dayStart]);
      const en = min([e.end, dayEnd]);
      const top = (s.getTime() - dayStart.getTime()) / 60000;
      const height = Math.max(20, (en.getTime() - s.getTime()) / 60000);
      return { event: e, top, height, col: 0, cols: 1 };
    })
    .sort((a, b) => a.top - b.top || b.height - a.height);

  // Group into clusters of transitively-overlapping events, assign columns greedily.
  let cluster: Placed[] = [];
  let colEnds: number[] = [];
  let clusterEnd = -1;
  const flush = () => {
    const n = colEnds.length;
    cluster.forEach((p) => (p.cols = n));
    cluster = [];
    colEnds = [];
  };
  for (const p of items) {
    if (p.top >= clusterEnd) flush();
    let c = colEnds.findIndex((end) => end <= p.top);
    if (c === -1) {
      c = colEnds.length;
      colEnds.push(0);
    }
    colEnds[c] = p.top + p.height;
    p.col = c;
    cluster.push(p);
    clusterEnd = Math.max(clusterEnd, p.top + p.height);
  }
  flush();
  return items;
}
