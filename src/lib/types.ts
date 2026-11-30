export interface Calendar {
  id: string;
  name: string;
  color: string;
  primary: boolean;
  writable: boolean;
}

export interface CalEvent {
  id: string;
  calendarId: string;
  title: string;
  description: string;
  location: string;
  start: Date;
  /** Exclusive end. For all-day events this is midnight of the day after the last day. */
  end: Date;
  allDay: boolean;
  recurring: boolean;
  htmlLink?: string;
  color?: string;
}

export interface EventDraft {
  calendarId: string;
  title: string;
  description: string;
  location: string;
  start: Date;
  end: Date;
  allDay: boolean;
}

export interface Backend {
  readonly kind: 'google' | 'demo';
  listCalendars(): Promise<Calendar[]>;
  listEvents(calendarIds: string[], from: Date, to: Date): Promise<CalEvent[]>;
  createEvent(draft: EventDraft): Promise<CalEvent>;
  updateEvent(original: CalEvent, draft: EventDraft): Promise<CalEvent>;
  deleteEvent(ev: CalEvent): Promise<void>;
}

export type ViewMode = 'month' | 'week' | 'day';
