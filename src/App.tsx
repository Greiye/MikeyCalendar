import { addDays, addMonths, addWeeks, format, isSameMonth, isSameYear, setHours, startOfHour } from 'date-fns';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { EventModal } from './components/EventModal';
import { defaultDraft } from './lib/draft';
import { MiniMonth } from './components/MiniMonth';
import { MonthView } from './components/MonthView';
import { TimeGridView } from './components/TimeGridView';
import { DemoBackend } from './lib/demo';
import { GoogleAuth, GoogleBackend } from './lib/google';
import { visibleRange } from './lib/layout';
import type { Backend, CalEvent, Calendar, EventDraft, ViewMode } from './lib/types';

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

type ModalState = { event: CalEvent | null; draft: EventDraft } | null;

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

  const range = useMemo(() => visibleRange(view, date), [view, date]);
  const calMap = useMemo(() => new Map(calendars.map((c) => [c.id, c])), [calendars]);
  const visibleIds = useMemo(() => calendars.filter((c) => !hidden.includes(c.id)).map((c) => c.id), [calendars, hidden]);
  const defaultCal = calendars.find((c) => c.primary && c.writable) ?? calendars.find((c) => c.writable);

  useEffect(() => persist('view', view), [view]);
  useEffect(() => persist('hiddenCalendars', hidden), [hidden]);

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
  };

  // Calendars
  useEffect(() => {
    if (!signedIn) return;
    backend.listCalendars().then(setCalendars, (e: Error) => setError(e.message));
  }, [signedIn]);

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
      setModal({ event: null, draft: defaultDraft(start, allDay, defaultCal.id) });
    },
    [defaultCal],
  );
  const openEdit = (e: CalEvent) =>
    setModal({
      event: e,
      draft: { calendarId: e.calendarId, title: e.title, description: e.description, location: e.location, start: e.start, end: e.end, allDay: e.allDay },
    });

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (modal || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select')) return;
      const k = e.key.toLowerCase();
      if (k === 'm') setView('month');
      else if (k === 'w') setView('week');
      else if (k === 'd') setView('day');
      else if (k === 't') setDate(new Date());
      else if (k === 'arrowright' || k === 'n' || k === 'j') step(1);
      else if (k === 'arrowleft' || k === 'p' || k === 'k') step(-1);
      else if (k === 'c') openCreate(startOfHour(setHours(date, Math.max(9, new Date().getHours() + 1))), false);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modal, step, openCreate, date]);

  const title = useMemo(() => {
    if (view === 'month') return format(date, 'MMMM yyyy');
    if (view === 'day') return format(date, 'EEEE, MMMM d, yyyy');
    const a = range.days[0];
    const b = range.days[6];
    if (isSameMonth(a, b)) return format(a, 'MMMM yyyy');
    if (isSameYear(a, b)) return `${format(a, 'MMM')} – ${format(b, 'MMM yyyy')}`;
    return `${format(a, 'MMM yyyy')} – ${format(b, 'MMM yyyy')}`;
  }, [view, date, range]);

  const save = async (d: EventDraft) => {
    if (modal?.event) await backend.updateEvent(modal.event, d);
    else await backend.createEvent(d);
    setModal(null);
    reload();
  };
  const remove = async () => {
    if (modal?.event) await backend.deleteEvent(modal.event);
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
    <div className={`app${sidebar ? ' with-sidebar' : ''}`}>
      <header className="toolbar">
        <button className="icon" onClick={() => setSidebar((s) => !s)} aria-label="Toggle sidebar">☰</button>
        <button className="btn" onClick={() => setDate(new Date())} title="Today (T)">Today</button>
        <div className="nav">
          <button className="icon" onClick={() => step(-1)} aria-label="Previous (←)">‹</button>
          <button className="icon" onClick={() => step(1)} aria-label="Next (→)">›</button>
        </div>
        <h1 className="title">{title}</h1>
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
          {backend.kind === 'demo' && (
            <button className="small-link" onClick={() => { (backend as DemoBackend).reset(); reload(); }}>Reset demo data</button>
          )}
          <p className="hint">Keys: T today · D/W/M view · ←/→ move · C create</p>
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
            events={events}
            calendars={calMap}
            onDayClick={(d) => openCreate(d, true)}
            onDayOpen={(d) => { setDate(d); setView('day'); }}
            onEventClick={openEdit}
          />
        ) : (
          <TimeGridView
            key={view}
            days={range.days}
            events={events}
            calendars={calMap}
            onSlotClick={openCreate}
            onDayOpen={(d) => { setDate(d); setView('day'); }}
            onEventClick={openEdit}
          />
        )}
      </main>

      {modal && (
        <EventModal
          event={modal.event}
          initial={modal.draft}
          calendars={calendars}
          onSave={save}
          onDelete={remove}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  );
}
