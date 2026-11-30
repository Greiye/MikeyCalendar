import { addDays, addHours, setHours, startOfDay, startOfWeek } from 'date-fns';
import type { Backend, CalEvent, Calendar, EventDraft } from './types';

const KEY = 'demo.events.v1';

const CALENDARS: Calendar[] = [
  { id: 'personal', name: 'Personal', color: '#2563eb', primary: true, writable: true },
  { id: 'work', name: 'Work', color: '#0d9488', primary: false, writable: true },
  { id: 'holidays', name: 'Holidays', color: '#c2410c', primary: false, writable: false },
];

function seed(): CalEvent[] {
  const wk = startOfWeek(new Date(), { weekStartsOn: 0 });
  const at = (day: number, h: number, m = 0) => addHours(setHours(addDays(wk, day), 0), h + m / 60);
  const ev = (
    id: string, calendarId: string, title: string, start: Date, end: Date, allDay = false, location = '',
  ): CalEvent => ({ id, calendarId, title, start, end, allDay, location, description: '', recurring: false });
  return [
    ev('d1', 'work', 'Standup', at(1, 9), at(1, 9.25)),
    ev('d2', 'work', 'Design review', at(1, 10), at(1, 11.5), false, 'Room 4B'),
    ev('d3', 'work', '1:1 with Sam', at(1, 10.5), at(1, 11)),
    ev('d4', 'personal', 'Gym', at(2, 7), at(2, 8)),
    ev('d5', 'work', 'Sprint planning', at(3, 13), at(3, 15)),
    ev('d6', 'personal', 'Dinner with Alex', at(4, 19), at(4, 21), false, 'Trattoria'),
    ev('d7', 'personal', 'Weekend trip', startOfDay(addDays(wk, 5)), startOfDay(addDays(wk, 8)), true),
    ev('d8', 'holidays', 'Public holiday', startOfDay(addDays(wk, 10)), startOfDay(addDays(wk, 11)), true),
    ev('d9', 'personal', 'Dentist', at(9, 15), at(9, 16)),
    ev('d10', 'work', 'Quarterly review', at(-4, 14), at(-4, 16)),
  ];
}

function load(): CalEvent[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      return (JSON.parse(raw) as CalEvent[]).map((e) => ({ ...e, start: new Date(e.start), end: new Date(e.end) }));
    }
  } catch {
    /* fall through */
  }
  return seed();
}

export class DemoBackend implements Backend {
  readonly kind = 'demo' as const;
  private events = load();

  private save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.events));
    } catch {
      /* ignore */
    }
  }

  async listCalendars() {
    return CALENDARS;
  }

  async listEvents(ids: string[], from: Date, to: Date) {
    return this.events.filter((e) => ids.includes(e.calendarId) && e.end > from && e.start < to);
  }

  async createEvent(d: EventDraft) {
    const e: CalEvent = { ...d, id: 'n' + Date.now().toString(36), recurring: false };
    this.events.push(e);
    this.save();
    return e;
  }

  async updateEvent(orig: CalEvent, d: EventDraft) {
    const e: CalEvent = { ...orig, ...d };
    this.events = this.events.map((x) => (x.id === orig.id ? e : x));
    this.save();
    return e;
  }

  async deleteEvent(ev: CalEvent) {
    this.events = this.events.filter((x) => x.id !== ev.id);
    this.save();
  }

  reset() {
    this.events = seed();
    this.save();
  }
}
