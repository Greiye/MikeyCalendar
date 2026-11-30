import { addDays, format, parseISO, startOfDay } from 'date-fns';
import type { Backend, CalEvent, Calendar, EventDraft, Task, TaskDraft, TaskList } from './types';

const SCOPE = 'https://www.googleapis.com/auth/calendar https://www.googleapis.com/auth/tasks';
const TASKS_API = 'https://tasks.googleapis.com/tasks/v1';
const API = 'https://www.googleapis.com/calendar/v3';
const TOKEN_KEY = 'gcal.token';

interface StoredToken {
  accessToken: string;
  expiresAt: number;
}

// Minimal typings for Google Identity Services token client.
interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}
interface TokenClient {
  callback: (r: TokenResponse) => void;
  error_callback?: (e: { type: string; message?: string }) => void;
  requestAccessToken(opts?: { prompt?: string; hint?: string }): void;
}
declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient(cfg: {
            client_id: string;
            scope: string;
            callback: (r: TokenResponse) => void;
            error_callback?: (e: { type: string; message?: string }) => void;
          }): TokenClient;
          revoke(token: string, done?: () => void): void;
        };
      };
    };
  }
}

let gisPromise: Promise<void> | null = null;
function loadGis(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  gisPromise ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Failed to load Google Identity Services'));
    document.head.appendChild(s);
  });
  return gisPromise;
}

function readToken(): StoredToken | null {
  try {
    const raw = sessionStorage.getItem(TOKEN_KEY);
    if (!raw) return null;
    const t = JSON.parse(raw) as StoredToken;
    return t.expiresAt - 60_000 > Date.now() ? t : null;
  } catch {
    return null;
  }
}

function writeToken(t: StoredToken | null) {
  try {
    if (t) sessionStorage.setItem(TOKEN_KEY, JSON.stringify(t));
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable */
  }
}

export class GoogleAuth {
  private client: TokenClient | null = null;
  private token: StoredToken | null = readToken();
  private pending: Array<{ resolve: (t: string) => void; reject: (e: Error) => void }> = [];

  private clientId: string;
  constructor(clientId: string) {
    this.clientId = clientId;
  }

  get signedIn() {
    return !!this.token && this.token.expiresAt > Date.now();
  }

  private async ensureClient() {
    await loadGis();
    if (this.client) return this.client;
    this.client = window.google!.accounts.oauth2.initTokenClient({
      client_id: this.clientId,
      scope: SCOPE,
      callback: (r) => {
        const waiters = this.pending.splice(0);
        if (r.error || !r.access_token) {
          const err = new Error(r.error_description || r.error || 'Authorization failed');
          waiters.forEach((w) => w.reject(err));
          return;
        }
        this.token = { accessToken: r.access_token, expiresAt: Date.now() + (r.expires_in ?? 3600) * 1000 };
        writeToken(this.token);
        waiters.forEach((w) => w.resolve(r.access_token!));
      },
      error_callback: (e) => {
        const waiters = this.pending.splice(0);
        waiters.forEach((w) => w.reject(new Error(e.message || e.type)));
      },
    });
    return this.client;
  }

  /** Must be called from a user gesture the first time (popup). */
  async signIn(prompt: '' | 'consent' = ''): Promise<string> {
    const client = await this.ensureClient();
    return new Promise((resolve, reject) => {
      this.pending.push({ resolve, reject });
      client.requestAccessToken({ prompt });
    });
  }

  async getToken(): Promise<string> {
    if (this.token && this.token.expiresAt - 60_000 > Date.now()) return this.token.accessToken;
    return this.signIn('');
  }

  signOut() {
    const t = this.token?.accessToken;
    this.token = null;
    writeToken(null);
    if (t && window.google?.accounts?.oauth2) window.google.accounts.oauth2.revoke(t);
  }

  invalidate() {
    this.token = null;
    writeToken(null);
  }
}

// ---- Google Calendar REST mapping ----

interface GDateTime {
  date?: string;
  dateTime?: string;
  timeZone?: string;
}
interface GEvent {
  id: string;
  status?: string;
  summary?: string;
  description?: string;
  location?: string;
  start: GDateTime;
  end: GDateTime;
  recurringEventId?: string;
  htmlLink?: string;
  colorId?: string;
}
interface GCalendarListEntry {
  id: string;
  summary: string;
  summaryOverride?: string;
  backgroundColor?: string;
  primary?: boolean;
  accessRole: 'freeBusyReader' | 'reader' | 'writer' | 'owner';
  selected?: boolean;
}

// Google's event color palette (colorId 1-11).
const EVENT_COLORS: Record<string, string> = {
  '1': '#7986cb', '2': '#33b679', '3': '#8e24aa', '4': '#e67c73', '5': '#f6bf26', '6': '#f4511e',
  '7': '#039be5', '8': '#616161', '9': '#3f51b5', '10': '#0b8043', '11': '#d50000',
};

function fromGoogle(calendarId: string, g: GEvent): CalEvent {
  const allDay = !!g.start.date;
  const start = allDay ? parseISO(g.start.date!) : new Date(g.start.dateTime!);
  const end = allDay ? parseISO(g.end.date!) : new Date(g.end.dateTime!);
  return {
    id: g.id,
    calendarId,
    title: g.summary ?? '(No title)',
    description: g.description ?? '',
    location: g.location ?? '',
    start,
    end,
    allDay,
    recurring: !!g.recurringEventId,
    htmlLink: g.htmlLink,
    color: g.colorId ? EVENT_COLORS[g.colorId] : undefined,
  };
}

function toGoogle(d: EventDraft) {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const body: Record<string, unknown> = {
    summary: d.title,
    description: d.description,
    location: d.location,
  };
  if (d.allDay) {
    const s = startOfDay(d.start);
    let e = startOfDay(d.end);
    if (e <= s) e = addDays(s, 1);
    body.start = { date: format(s, 'yyyy-MM-dd'), dateTime: null };
    body.end = { date: format(e, 'yyyy-MM-dd'), dateTime: null };
  } else {
    body.start = { dateTime: d.start.toISOString(), timeZone: tz, date: null };
    body.end = { dateTime: d.end.toISOString(), timeZone: tz, date: null };
  }
  return body;
}

export class GoogleBackend implements Backend {
  readonly kind = 'google' as const;
  private auth: GoogleAuth;
  constructor(auth: GoogleAuth) {
    this.auth = auth;
  }

  private async req<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
    const token = await this.auth.getToken();
    const res = await fetch(path.startsWith('https://') ? path : API + path, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    });
    if (res.status === 401 && retry) {
      this.auth.invalidate();
      return this.req<T>(path, init, false);
    }
    if (!res.ok) {
      let msg = `${res.status} ${res.statusText}`;
      try {
        const j = await res.json();
        msg = j.error?.message ?? msg;
      } catch {
        /* ignore */
      }
      throw new Error(msg);
    }
    return (res.status === 204 ? undefined : await res.json()) as T;
  }

  async listCalendars(): Promise<Calendar[]> {
    const out: Calendar[] = [];
    let pageToken: string | undefined;
    do {
      const q = new URLSearchParams({ maxResults: '250' });
      if (pageToken) q.set('pageToken', pageToken);
      const r = await this.req<{ items: GCalendarListEntry[]; nextPageToken?: string }>(`/users/me/calendarList?${q}`);
      for (const c of r.items ?? []) {
        if (c.accessRole === 'freeBusyReader') continue;
        out.push({
          id: c.id,
          name: c.summaryOverride ?? c.summary,
          color: c.backgroundColor ?? '#2563eb',
          primary: !!c.primary,
          writable: c.accessRole === 'owner' || c.accessRole === 'writer',
        });
      }
      pageToken = r.nextPageToken;
    } while (pageToken);
    return out.sort((a, b) => Number(b.primary) - Number(a.primary) || a.name.localeCompare(b.name));
  }

  async listEvents(calendarIds: string[], from: Date, to: Date): Promise<CalEvent[]> {
    const lists = await Promise.all(
      calendarIds.map(async (cid) => {
        const events: CalEvent[] = [];
        let pageToken: string | undefined;
        do {
          const q = new URLSearchParams({
            timeMin: from.toISOString(),
            timeMax: to.toISOString(),
            singleEvents: 'true',
            orderBy: 'startTime',
            maxResults: '2500',
          });
          if (pageToken) q.set('pageToken', pageToken);
          const r = await this.req<{ items: GEvent[]; nextPageToken?: string }>(
            `/calendars/${encodeURIComponent(cid)}/events?${q}`,
          );
          for (const g of r.items ?? []) if (g.status !== 'cancelled') events.push(fromGoogle(cid, g));
          pageToken = r.nextPageToken;
        } while (pageToken);
        return events;
      }),
    );
    return lists.flat();
  }

  async createEvent(d: EventDraft): Promise<CalEvent> {
    const g = await this.req<GEvent>(`/calendars/${encodeURIComponent(d.calendarId)}/events`, {
      method: 'POST',
      body: JSON.stringify(toGoogle(d)),
    });
    return fromGoogle(d.calendarId, g);
  }

  async updateEvent(orig: CalEvent, d: EventDraft): Promise<CalEvent> {
    let calId = orig.calendarId;
    if (d.calendarId !== orig.calendarId) {
      await this.req<GEvent>(
        `/calendars/${encodeURIComponent(calId)}/events/${encodeURIComponent(orig.id)}/move?destination=${encodeURIComponent(d.calendarId)}`,
        { method: 'POST' },
      );
      calId = d.calendarId;
    }
    const g = await this.req<GEvent>(`/calendars/${encodeURIComponent(calId)}/events/${encodeURIComponent(orig.id)}`, {
      method: 'PATCH',
      body: JSON.stringify(toGoogle(d)),
    });
    return fromGoogle(calId, g);
  }

  async deleteEvent(ev: CalEvent): Promise<void> {
    await this.req<void>(`/calendars/${encodeURIComponent(ev.calendarId)}/events/${encodeURIComponent(ev.id)}`, {
      method: 'DELETE',
    });
  }

  // ---- Google Tasks ----

  async listTaskLists(): Promise<TaskList[]> {
    const out: TaskList[] = [];
    let pageToken: string | undefined;
    do {
      const q = new URLSearchParams({ maxResults: '100' });
      if (pageToken) q.set('pageToken', pageToken);
      const r = await this.req<{ items?: GTaskList[]; nextPageToken?: string }>(`${TASKS_API}/users/@me/lists?${q}`);
      for (const l of r.items ?? []) out.push({ id: l.id, title: l.title, color: TASK_COLORS[out.length % TASK_COLORS.length] });
      pageToken = r.nextPageToken;
    } while (pageToken);
    return out;
  }

  async listTasks(listIds: string[]): Promise<Task[]> {
    const lists = await Promise.all(
      listIds.map(async (lid) => {
        const tasks: Task[] = [];
        let pageToken: string | undefined;
        do {
          const q = new URLSearchParams({ maxResults: '100', showCompleted: 'true', showHidden: 'true' });
          if (pageToken) q.set('pageToken', pageToken);
          const r = await this.req<{ items?: GTask[]; nextPageToken?: string }>(
            `${TASKS_API}/lists/${encodeURIComponent(lid)}/tasks?${q}`,
          );
          for (const t of r.items ?? []) if (!t.deleted) tasks.push(taskFromGoogle(lid, t));
          pageToken = r.nextPageToken;
        } while (pageToken);
        return tasks;
      }),
    );
    return lists.flat();
  }

  async createTask(d: TaskDraft): Promise<Task> {
    const t = await this.req<GTask>(`${TASKS_API}/lists/${encodeURIComponent(d.listId)}/tasks`, {
      method: 'POST',
      body: JSON.stringify(taskToGoogle(d)),
    });
    return taskFromGoogle(d.listId, t);
  }

  async updateTask(orig: Task, d: TaskDraft): Promise<Task> {
    if (d.listId !== orig.listId) {
      // Tasks API can't move across lists reliably; recreate in the target list.
      const created = await this.createTask(d);
      await this.deleteTask(orig);
      return created;
    }
    const t = await this.req<GTask>(
      `${TASKS_API}/lists/${encodeURIComponent(orig.listId)}/tasks/${encodeURIComponent(orig.id)}`,
      { method: 'PATCH', body: JSON.stringify(taskToGoogle(d)) },
    );
    return taskFromGoogle(orig.listId, t);
  }

  async deleteTask(task: Task): Promise<void> {
    await this.req<void>(`${TASKS_API}/lists/${encodeURIComponent(task.listId)}/tasks/${encodeURIComponent(task.id)}`, {
      method: 'DELETE',
    });
  }
}

interface GTaskList {
  id: string;
  title: string;
}
interface GTask {
  id: string;
  title?: string;
  notes?: string;
  due?: string;
  status: 'needsAction' | 'completed';
  deleted?: boolean;
  parent?: string;
  position?: string;
}

export const TASK_COLORS = ['#7c3aed', '#db2777', '#0891b2', '#65a30d', '#ca8a04'];

function taskFromGoogle(listId: string, t: GTask): Task {
  return {
    id: t.id,
    listId,
    title: t.title || '(No title)',
    notes: t.notes ?? '',
    // Due is a date encoded as UTC midnight; take the date part as a local date.
    due: t.due ? parseISO(t.due.slice(0, 10)) : null,
    completed: t.status === 'completed',
    parentId: t.parent,
    position: t.position,
  };
}

function taskToGoogle(d: TaskDraft) {
  return {
    title: d.title,
    notes: d.notes,
    due: d.due ? `${format(d.due, 'yyyy-MM-dd')}T00:00:00.000Z` : null,
    status: d.completed ? 'completed' : 'needsAction',
    ...(d.completed ? {} : { completed: null }),
  };
}
