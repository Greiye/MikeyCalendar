import { format, parse } from 'date-fns';
import { useEffect, useRef, useState } from 'react';
import type { Task, TaskDraft, TaskList } from '../lib/types';

interface Props {
  task: Task | null; // null = create
  initial: TaskDraft;
  lists: TaskList[];
  onSave: (draft: TaskDraft) => Promise<void>;
  onDelete: () => Promise<void>;
  onClose: () => void;
  onSwitchToEvent?: () => void;
}

const D = 'yyyy-MM-dd';

export function TaskModal({ task, initial, lists, onSave, onDelete, onClose, onSwitchToEvent }: Props) {
  const [title, setTitle] = useState(initial.title);
  const [due, setDue] = useState(initial.due ? format(initial.due, D) : '');
  const [notes, setNotes] = useState(initial.notes);
  const [listId, setListId] = useState(initial.listId);
  const [completed, setCompleted] = useState(initial.completed);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const list = lists.find((l) => l.id === listId);

  useEffect(() => {
    titleRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const dueDate = due ? parse(due, D, new Date()) : null;
    if (dueDate && isNaN(dueDate.getTime())) return setError('Invalid date.');
    setBusy(true);
    setError(null);
    try {
      await onSave({ listId, title: title.trim() || '(No title)', notes, due: dueDate, completed });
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

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal" onSubmit={submit} role="dialog" aria-modal="true" aria-label={task ? 'Edit task' : 'New task'}>
        <div className="modal-bar" style={{ background: list?.color }} />
        {onSwitchToEvent && (
          <div className="seg kind">
            <button type="button" onClick={onSwitchToEvent}>Event</button>
            <button type="button" className="on">Task</button>
          </div>
        )}
        <input ref={titleRef} className="modal-title" placeholder="Add task" value={title} onChange={(e) => setTitle(e.target.value)} />
        <div className="task-due">
          <span className="lbl">Due</span>
          <input type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Due date" />
          {due && (
            <button type="button" className="btn ghost" onClick={() => setDue('')}>
              No date
            </button>
          )}
        </div>
        <textarea className="field" placeholder="Notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
        <select className="field" value={listId} onChange={(e) => setListId(e.target.value)} aria-label="Task list">
          {lists.map((l) => (
            <option key={l.id} value={l.id}>
              {l.title}
            </option>
          ))}
        </select>
        {task && (
          <label className="row check">
            <input type="checkbox" checked={completed} onChange={(e) => setCompleted(e.target.checked)} />
            Completed
          </label>
        )}
        {task?.parentId && <p className="note">This is a subtask.</p>}
        {task && listId !== task.listId && <p className="note">Moving to another list recreates the task there.</p>}
        {error && <p className="error">{error}</p>}
        <div className="modal-actions">
          {task && (
            <button type="button" className={`btn danger${confirmDelete ? ' armed' : ''}`} onClick={remove} disabled={busy}>
              {confirmDelete ? 'Confirm delete' : 'Delete'}
            </button>
          )}
          <span className="grow" />
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </div>
  );
}
