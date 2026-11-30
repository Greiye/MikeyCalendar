import { addDays, startOfDay, addMonths, addWeeks, format, isSameMonth, isSameYear, setHours, startOfHour } from 'date-fns';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { EventModal } from './components/EventModal';
import { TaskModal } from './components/TaskModal';
import { TasksPanel } from './components/TasksPanel';
import { SettingsModal } from './components/SettingsModal';
import { applyTheme, loadTheme, type Theme } from './lib/theme';
import { defaultDraft } from './lib/draft';
import { MiniMonth } from './components/MiniMonth';
import { MonthView } from './components/MonthView';
import { TimeGridView } from './components/TimeGridView';
import { DemoBackend } from './lib/demo';
import { GoogleAuth, GoogleBackend } from './lib/google';
import { visibleRange } from './lib/layout';
import type { Backend, CalEvent, Calendar, EventDraft, Task, TaskDraft, TaskList, ViewMode } from './lib/types';

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
const forceDemo = new URLSearchParams(location.search).has('demo');
const auth = CLIENT_ID && !forceDemo ? new GoogleAuth(CLIENT_ID) : null;
const backend: Backend = auth ? new GoogleBackend(auth) : new DemoBackend();

function store<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
function persist(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* ignore */
  }
}

type ModalState =
  | { kind: 'event'; event: CalEvent | null; draft: EventDraft }
  | { kind: 'task'; task: Task | null; draft: TaskDraft; fromEvent?: EventDraft }
  | null;

function taskToItem(t: Task, color?: string): CalEvent {
  const start = startOfDay(t.due!);
  return {
    id: 'task:' + t.id,
    calendarId: 'tasklist:' + t.listId,
    title: t.title,
    description: t.notes,
    location: '',
    start,
    end: addDays(start, 1),
    allDay: true,
    recurring: false,
    color,
    task: t,
  };
}

export default function App() {
  const [signedIn, setSignedIn] = useState(() => !auth || auth.signedIn);
  const [authError, setAuthError] = useState<string | null>(null);
  const [view, setView] = useState<ViewMode>(() => store<ViewMode>('view', 'month'));
  const [date, setDate] = useState(() => new Date());
  const [calendars, setCalendars] = useState<Calendar[]>([]);
  const [hidden, setHidden] = useState<string[]>(() => store<string[]>('hiddenCalendars', []));
  const [events, setEvents] = useState<CalEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modal, setModal] = useState<ModalState>(null);
  const [sidebar, setSidebar] = useState(() => window.innerWidth > 900);
  const [reloadKey, setReloadKey] = useState(0);
  const [theme, setTheme] = useState<Theme>(loadTheme);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [taskLists, setTaskLists] = useState<TaskList[]>([]);
  const [hiddenLists, setHiddenLists] = useState<string[]>(() => store<string[]>('hiddenTaskLists', []));
  const [tasks, setTasks] = useState<Task[]>([]);
  const [tasksPanel, setTasksPanel] = useState(() => store<boolean>('tasksPanel', window.innerWidth > 1200));

  const range = useMemo(() => visibleRange(view, date), [view, date]);
  const calMap = useMemo(() => new Map(calendars.map((c) => [c.id, c])), [calendars]);
  const visibleIds = useMemo(() => calendars.filter((c) => !hidden.includes(c.id)).map((c) => c.id), [calendars, hidden]);
  const defaultCal = calendars.find((c) => c.primary && c.writable) ?? calendars.find((c) => c.writable);

  useEffect(() => persist('view', view), [view]);
  useEffect(() => applyTheme(theme), [theme]);
  useEffect(() => persist('hiddenCalendars', hidden), [hidden]);
  useEffect(() => persist('hiddenTaskLists', hiddenLists), [hiddenLists]);
  useEffect(() => persist('tasksPanel', tasksPanel), [tasksPanel]);

  const listMap = useMemo(() => new Map(taskLists.map((l) => [l.id, l])), [taskLists]);
  const visibleListIds = useMemo(() => taskLists.filter((l) => !hiddenLists.includes(l.id)).map((l) => l.id), [taskLists, hiddenLists]);
  const calendarItems = useMemo(
    () => [...events, ...tasks.filter((t) => t.due).map((t) => taskToItem(t, listMap.get(t.listId)?.color))],
    [events, tasks, listMap],
  );

  const signIn = async () => {
    setAuthError(null);
    try {
      await auth!.signIn('');
      setSignedIn(true);
    } catch (e) {
      setAuthError((e as Error).message);
    }
  };
  const signOut = () => {
    auth?.signOut();
    setSignedIn(false);
    setCalendars([]);
    setEvents([]);
    setTaskLists([]);
    setTasks([]);
  };

  // Calendars
  useEffect(() => {
    if (!signedIn) return;
    backend.listCalendars().then(setCalendars, (e: Error) => setError(e.message));
  }, [signedIn]);

  // Task lists
  useEffect(() => {
    if (!signedIn) return;
    backend.listTaskLists().then(setTaskLists, (e: Error) => setError(`Tasks: ${e.message}`));
  }, [signedIn]);

  // All tasks in visible lists (Tasks API has no server-side range filter worth using for undated tasks)
  useEffect(() => {
    if (!signedIn || visibleListIds.length === 0) {
      setTasks([]);
      return;
    }
    let cancelled = false;
    backend
      .listTasks(visibleListIds)
      .then((t) => !cancelled && setTasks(t))
      .catch((e: Error) => !cancelled && setError(`Tasks: ${e.message}`));
    return () => {
      cancelled = true;
    };
  }, [signedIn, visibleListIds, reloadKey]);

  // Events for visible range
  useEffect(() => {
    if (!signedIn || visibleIds.length === 0) {
      setEvents([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    backend
      .listEvents(visibleIds, range.from, range.to)
      .then((ev) => {
        if (!cancelled) {
          setEvents(ev);
          setError(null);
        }
      })
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [signedIn, visibleIds, range.from, range.to, reloadKey]);

  const reload = () => setReloadKey((k) => k + 1);

  const step = useCallback(
    (dir: 1 | -1) =>
      setDate((d) => (view === 'month' ? addMonths(d, dir) : view === 'week' ? addWeeks(d, dir) : addDays(d, dir))),
    [view],
  );

  const openCreate = useCallback(
    (start: Date, allDay: boolean) => {
      if (!defaultCal) return;
      setModal({ kind: 'event', event: null, draft: defaultDraft(start, allDay, defaultCal.id) });
    },
    [defaultCal],
  );
  const openTask = (t: Task) =>
    setModal({ kind: 'task', task: t, draft: { listId: t.listId, title: t.title, notes: t.notes, due: t.due, completed: t.completed } });
  const openEdit = (e: CalEvent) =>
    e.task
      ? openTask(e.task)
      : setModal({
      kind: 'event',
      event: e,
      draft: { calendarId: e.calendarId, title: e.title, description: e.description, location: e.location, start: e.start, end: e.end, allDay: e.allDay },
    });

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (modal || settingsOpen || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select')) return;
      const k = e.key.toLowerCase();
      if (k === 'm') setView('month');
      else if (k === 'w') setView('week');
      else if (k === 'd') setView('day');
      else if (k === 't') setDate(new Date());
      else if (k === 'arrowright' || k === 'n' || k === 'j') step(1);
      else if (k === 'arrowleft' || k === 'p' || k === 'k') step(-1);
      else if (k === 'g') setTasksPanel((v) => !v);
      else if (k === 'c') openCreate(startOfHour(setHours(date, Math.max(9, new Date().getHours() + 1))), false);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modal, settingsOpen, step, openCreate, date]);

  const title = useMemo(() => {
    if (view === 'month') return format(date, 'MMMM yyyy');
    if (view === 'day') return format(date, 'EEEE, MMMM d, yyyy');
    const a = range.days[0];
    const b = range.days[6];
    if (isSameMonth(a, b)) return format(a, 'MMMM yyyy');
    if (isSameYear(a, b)) return `${format(a, 'MMM')} – ${format(b, 'MMM yyyy')}`;
    return `${format(a, 'MMM yyyy')} – ${format(b, 'MMM yyyy')}`;
  }, [view, date, range]);

  const toggleTask = async (t: Task) => {
    const next = { ...t, completed: !t.completed };
    setTasks((ts) => ts.map((x) => (x.id === t.id && x.listId === t.listId ? next : x)));
    try {
      await backend.updateTask(t, { listId: t.listId, title: t.title, notes: t.notes, due: t.due, completed: !t.completed });
    } catch (e) {
      setError(`Tasks: ${(e as Error).message}`);
      reload();
    }
  };
  const quickAdd = async (title: string, listId: string) => {
    const t = await backend.createTask({ listId, title, notes: '', due: null, completed: false });
    setTasks((ts) => [...ts, t]);
  };
  const saveTask = async (d: TaskDraft) => {
    if (modal?.kind !== 'task') return;
    if (modal.task) await backend.updateTask(modal.task, d);
    else await backend.createTask(d);
    setModal(null);
    reload();
  };
  const removeTask = async () => {
    if (modal?.kind === 'task' && modal.task) await backend.deleteTask(modal.task);
    setModal(null);
    reload();
  };
  const switchToTask = () => {
    if (modal?.kind !== 'event' || !visibleListIds.length && !taskLists.length) return;
    const listId = visibleListIds[0] ?? taskLists[0].id;
    setModal({ kind: 'task', task: null, draft: { listId, title: modal.draft.title, notes: '', due: startOfDay(modal.draft.start), completed: false }, fromEvent: modal.draft });
  };

  const save = async (d: EventDraft) => {
    if (modal?.kind === 'event' && modal.event) await backend.updateEvent(modal.event, d);
    else await backend.createEvent(d);
    setModal(null);
    reload();
  };
  const remove = async () => {
    if (modal?.kind === 'event' && modal.event) await backend.deleteEvent(modal.event);
    setModal(null);
    reload();
  };

  if (!signedIn) {
    return (
      <div className="signin">
        <div className="signin-card">
          <h1>Calendar</h1>
          <p>Sign in with Google to see and edit your calendars.</p>
          <button className="btn primary big" onClick={signIn}>Sign in with Google</button>
          {authError && <p className="error">{authError}</p>}
          <a className="small-link" href="?demo">Try demo data instead</a>
        </div>
      </div>
    );
  }

  return (
    <div className={`app${sidebar ? ' with-sidebar' : ''}${tasksPanel ? ' with-tasks' : ''}`}>
      <header className="toolbar">
        <button className="icon" onClick={() => setSidebar((s) => !s)} aria-label="Toggle sidebar">☰</button>
        <button className="btn" onClick={() => setDate(new Date())} title="Today (T)">Today</button>
        <div className="nav">
          <button className="icon" onClick={() => step(-1)} aria-label="Previous (←)">‹</button>
          <button className="icon" onClick={() => step(1)} aria-label="Next (→)">›</button>
        </div>
        <h1 className="title"><span className="title-text">{title}</span></h1>
        {loading && <span className="spinner" aria-label="Loading" />}
        <span className="grow" />
        {backend.kind === 'demo' && (
          <span className="badge" title={CLIENT_ID ? 'Remove ?demo from the URL to use Google' : 'Set VITE_GOOGLE_CLIENT_ID to connect Google Calendar'}>
            Demo data
          </span>
        )}
        <div className="seg" role="tablist">
          {(['day', 'week', 'month'] as ViewMode[]).map((v) => (
            <button key={v} role="tab" aria-selected={view === v} className={view === v ? 'on' : ''} onClick={() => setView(v)} title={`${v[0].toUpperCase()}`}>
              {v[0].toUpperCase() + v.slice(1)}
            </button>
          ))}
        </div>
        <button className={`btn${tasksPanel ? ' on' : ''}`} onClick={() => setTasksPanel((v) => !v)} aria-pressed={tasksPanel} title="Tasks (G)">
          ✓ Tasks
        </button>
        <button className="icon settings-btn" onClick={() => setSettingsOpen(true)} aria-label="Settings" title="Settings">⚙</button>
        {auth && <button className="btn ghost" onClick={signOut}>Sign out</button>}
      </header>

      {sidebar && (
        <aside className="sidebar">
          <button className="btn primary create" onClick={() => openCreate(startOfHour(setHours(date, Math.max(9, new Date().getHours() + 1))), false)} disabled={!defaultCal}>
            + Create
          </button>
          <MiniMonth selected={date} onPick={(d) => { setDate(d); if (window.innerWidth <= 900) setSidebar(false); }} />
          <div className="cals">
            <h2>Calendars</h2>
            {calendars.map((c) => (
              <label key={c.id} className="cal-row">
                <input
                  type="checkbox"
                  checked={!hidden.includes(c.id)}
                  onChange={(e) => setHidden((h) => (e.target.checked ? h.filter((x) => x !== c.id) : [...h, c.id]))}
                  style={{ accentColor: c.color }}
                />
                <span className="cal-name">{c.name}</span>
              </label>
            ))}
          </div>
          {taskLists.length > 0 && (
            <div className="cals">
              <h2>Task lists</h2>
              {taskLists.map((l) => (
                <label key={l.id} className="cal-row">
                  <input
                    type="checkbox"
                    checked={!hiddenLists.includes(l.id)}
                    onChange={(e) => setHiddenLists((h) => (e.target.checked ? h.filter((x) => x !== l.id) : [...h, l.id]))}
                    style={{ accentColor: l.color }}
                  />
                  <span className="cal-name">{l.title}</span>
                </label>
              ))}
            </div>
          )}
          {backend.kind === 'demo' && (
            <button className="small-link" onClick={() => { (backend as DemoBackend).reset(); reload(); }}>Reset demo data</button>
          )}
          <button className="btn settings-link" onClick={() => setSettingsOpen(true)}>⚙ Settings</button>
          <p className="hint">Keys: T today · D/W/M view · ←/→ move · C create · G tasks</p>
        </aside>
      )}

      <main className="main">
        {error && (
          <div className="banner error" role="alert">
            {error} <button className="btn ghost" onClick={reload}>Retry</button>
          </div>
        )}
        {view === 'month' ? (
          <MonthView
            date={date}
            days={range.days}
            events={calendarItems}
            calendars={calMap}
            onTaskToggle={toggleTask}
            onDayClick={(d) => openCreate(d, true)}
            onDayOpen={(d) => { setDate(d); setView('day'); }}
            onEventClick={openEdit}
          />
        ) : (
          <TimeGridView
            key={view}
            days={range.days}
            events={calendarItems}
            calendars={calMap}
            onTaskToggle={toggleTask}
            onSlotClick={openCreate}
            onDayOpen={(d) => { setDate(d); setView('day'); }}
            onEventClick={openEdit}
          />
        )}
      </main>

      {tasksPanel && (
        <TasksPanel
          tasks={tasks}
          lists={taskLists.filter((l) => visibleListIds.includes(l.id))}
          onToggle={toggleTask}
          onOpen={openTask}
          onQuickAdd={quickAdd}
          onClose={() => setTasksPanel(false)}
        />
      )}

      {settingsOpen && <SettingsModal theme={theme} onTheme={setTheme} onClose={() => setSettingsOpen(false)} />}

      {modal?.kind === 'event' && (
        <EventModal
          event={modal.event}
          initial={modal.draft}
          calendars={calendars}
          onSave={save}
          onDelete={remove}
          onClose={() => setModal(null)}
          onSwitchToTask={!modal.event && taskLists.length ? switchToTask : undefined}
        />
      )}
      {modal?.kind === 'task' && (
        <TaskModal
          key={modal.task?.id ?? 'new'}
          task={modal.task}
          initial={modal.draft}
          lists={taskLists}
          onSave={saveTask}
          onDelete={removeTask}
          onClose={() => setModal(null)}
          onSwitchToEvent={modal.fromEvent ? () => setModal({ kind: 'event', event: null, draft: modal.fromEvent! }) : undefined}
        />
      )}
    </div>
  );
}
