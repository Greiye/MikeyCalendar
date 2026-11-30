import { addDays, addHours, startOfDay } from 'date-fns';
import type { EventDraft } from './types';

export function defaultDraft(start: Date, allDay: boolean, calendarId: string): EventDraft {
  return {
    calendarId,
    title: '',
    description: '',
    location: '',
    start,
    end: allDay ? addDays(startOfDay(start), 1) : addHours(start, 1),
    allDay,
  };
}
