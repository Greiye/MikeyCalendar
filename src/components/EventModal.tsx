import { addDays, format, parse, startOfDay } from 'date-fns';
import { useEffect, useRef, useState } from 'react';
import type { CalEvent, Calendar, EventDraft } from '../lib/types';

interface Props {
  event: CalEvent | null; // null = create
  initial: EventDraft;
  calendars: Calendar[];
  onSave: (draft: EventDraft) => Promise<void>;
  onDelete: () => Promise<void>;
  onClose: () => void;
  onSwitchToTask?: () => void;
}

const D = 'yyyy-MM-dd';
const T = 'HH:mm';

export function EventModal({ event, initial, calendars, onSave, onDelete, onClose, onSwitchToTask }: Props) {
  const cal = calendars.find((c) => c.id === (event?.calendarId ?? initial.calendarId));
  const readOnly = !!event && !cal?.writable;
  const writable = calendars.filter((c) => c.writable);

  const [title, setTitle] = useState(initial.title);
  const [allDay, setAllDay] = useState(initial.allDay);
  const [startDate, setStartDate] = useState(format(initial.start, D));
  const [startTime, setStartTime] = useState(format(initial.start, T));
  // All-day end is exclusive in storage; show inclusive last day.
  const [endDate, setEndDate] = useState(format(initial.allDay ? addDays(initial.end, -1) : initial.end, D));
  const [endTime, setEndTime] = useState(format(initial.end, T));
  const [location, setLocation] = useState(initial.location);
  const [description, setDescription] = useState(initial.description);
  const [calendarId, setCalendarId] = useState(initial.calendarId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    titleRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const build = (): EventDraft | string => {
    const s = allDay
      ? parse(startDate, D, new Date())
      : parse(`${startDate} ${startTime}`, `${D} ${T}`, new Date());
    let e = allDay ? addDays(parse(endDate, D, new Date()), 1) : parse(`${endDate} ${endTime}`, `${D} ${T}`, new Date());
    if (isNaN(s.getTime()) || isNaN(e.getTime())) return 'Invalid date or time.';
    if (allDay && e <= s) e = addDays(startOfDay(s), 1);
    if (!allDay && e <= s) return 'End must be after start.';
    return { calendarId, title: title.trim() || '(No title)', description, location, start: s, end: e, allDay };
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const d = build();
    if (typeof d === 'string') return setError(d);
    setBusy(true);
    setError(null);
    try {
      await onSave(d);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!confirmDelete) return setConfirmDelete(true);
    setBusy(true);
    try {
      await onDelete();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  // Keep end after start when start moves.
  const onStartDate = (v: string) => {
    const delta =
      parse(endDate, D, new Date()).getTime() - parse(startDate, D, new Date()).getTime();
    setStartDate(v);
    const ns = parse(v, D, new Date());
    if (!isNaN(ns.getTime()) && !isNaN(delta)) setEndDate(format(new Date(ns.getTime() + Math.max(0, delta)), D));
  };
  const onStartTime = (v: string) => {
    const os = parse(`${startDate} ${startTime}`, `${D} ${T}`, new Date());
    const oe = parse(`${endDate} ${endTime}`, `${D} ${T}`, new Date());
    setStartTime(v);
    const ns = parse(`${startDate} ${v}`, `${D} ${T}`, new Date());
    if ([os, oe, ns].every((x) => !isNaN(x.getTime()))) {
      const ne = new Date(ns.getTime() + Math.max(15 * 60000, oe.getTime() - os.getTime()));
      setEndDate(format(ne, D));
      setEndTime(format(ne, T));
    }
  };

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal" onSubmit={submit} role="dialog" aria-modal="true" aria-label={event ? 'Edit event' : 'New event'}>
        <div className="modal-bar" style={{ background: cal?.color }} />
        {onSwitchToTask && (
          <div className="seg kind">
            <button type="button" className="on">Event</button>
            <button type="button" onClick={onSwitchToTask}>Task</button>
          </div>
        )}
        <input
          ref={titleRef}
          className="modal-title"
          placeholder="Add title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          disabled={readOnly}
        />
        <label className="row check">
          <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} disabled={readOnly} />
          All day
        </label>
        <div className="when">
          <span className="lbl">Start</span>
          <input type="date" value={startDate} onChange={(e) => onStartDate(e.target.value)} disabled={readOnly} aria-label="Start date" />
          {!allDay && <input type="time" value={startTime} onChange={(e) => onStartTime(e.target.value)} disabled={readOnly} aria-label="Start time" step={300} />}
          <span className="lbl">End</span>
          <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} disabled={readOnly} aria-label="End date" />
          {!allDay && <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} disabled={readOnly} aria-label="End time" step={300} />}
        </div>
        <input className="field" placeholder="Location" value={location} onChange={(e) => setLocation(e.target.value)} disabled={readOnly} />
        <textarea className="field" placeholder="Description" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} disabled={readOnly} />
        <select className="field" value={calendarId} onChange={(e) => setCalendarId(e.target.value)} disabled={readOnly} aria-label="Calendar">
          {(readOnly ? calendars.filter((c) => c.id === calendarId) : writable).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        {event?.recurring && <p className="note">This is one occurrence of a repeating event. Changes apply to this occurrence only.</p>}
        {readOnly && <p className="note">This calendar is read-only.</p>}
        {error && <p className="error">{error}</p>}
        <div className="modal-actions">
          {event && !readOnly && (
            <button type="button" className={`btn danger${confirmDelete ? ' armed' : ''}`} onClick={remove} disabled={busy}>
              {confirmDelete ? 'Confirm delete' : 'Delete'}
            </button>
          )}
          {event?.htmlLink && (
            <a className="btn ghost" href={event.htmlLink} target="_blank" rel="noreferrer">
              Open in Google
            </a>
          )}
          <span className="grow" />
          <button type="button" className="btn ghost" onClick={onClose}>
            {readOnly ? 'Close' : 'Cancel'}
          </button>
          {!readOnly && (
            <button type="submit" className="btn primary" disabled={busy}>
              {busy ? 'Saving…' : 'Save'}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

