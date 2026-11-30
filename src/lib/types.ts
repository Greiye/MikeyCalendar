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
  /** Set when this calendar item is a Google Task rendered on the calendar. */
  task?: Task;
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

export interface Backend extends TaskBackend {
  readonly kind: 'google' | 'demo';
  listCalendars(): Promise<Calendar[]>;
  listEvents(calendarIds: string[], from: Date, to: Date): Promise<CalEvent[]>;
  createEvent(draft: EventDraft): Promise<CalEvent>;
  updateEvent(original: CalEvent, draft: EventDraft): Promise<CalEvent>;
  deleteEvent(ev: CalEvent): Promise<void>;
}

export interface TaskList {
  id: string;
  title: string;
  color: string;
}

export interface Task {
  id: string;
  listId: string;
  title: string;
  notes: string;
  /** Local midnight of the due date (Google Tasks due dates have no time). */
  due: Date | null;
  completed: boolean;
  parentId?: string;
  position?: string;
}

export interface TaskDraft {
  listId: string;
  title: string;
  notes: string;
  due: Date | null;
  completed: boolean;
}

export interface TaskBackend {
  listTaskLists(): Promise<TaskList[]>;
  listTasks(listIds: string[]): Promise<Task[]>;
  createTask(draft: TaskDraft): Promise<Task>;
  updateTask(original: Task, draft: TaskDraft): Promise<Task>;
  deleteTask(task: Task): Promise<void>;
}

export type ViewMode = 'month' | 'week' | 'day';
