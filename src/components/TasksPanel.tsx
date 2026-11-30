import { differenceInCalendarDays, format, isThisYear, startOfDay } from 'date-fns';
import { useState } from 'react';
import type { Task, TaskList } from '../lib/types';

interface Props {
  tasks: Task[];
  lists: TaskList[];
  defaultListId?: string;
  onToggle: (t: Task) => void;
  onOpen: (t: Task) => void;
  onQuickAdd: (title: string, listId: string) => Promise<void>;
  onClose: () => void;
}

function dueLabel(d: Date) {
  const n = differenceInCalendarDays(d, startOfDay(new Date()));
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  if (n > 1 && n < 7) return format(d, 'EEEE');
  return format(d, isThisYear(d) ? 'MMM d' : 'MMM d, yyyy');
}

export function TasksPanel({ tasks, lists, defaultListId, onToggle, onOpen, onQuickAdd, onClose }: Props) {
  const [text, setText] = useState('');
  const [pickedList, setListId] = useState(defaultListId ?? '');
  const listId = lists.some((l) => l.id === pickedList) ? pickedList : (lists[0]?.id ?? '');
  const [showDone, setShowDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const listMap = new Map(lists.map((l) => [l.id, l]));
  const today = startOfDay(new Date());

  const open = tasks.filter((t) => !t.completed);
  const done = tasks.filter((t) => t.completed);
  const byDue = (a: Task, b: Task) => (a.due?.getTime() ?? 0) - (b.due?.getTime() ?? 0) || (a.position ?? '').localeCompare(b.position ?? '');
  const groups: Array<[string, Task[]]> = [
    ['Overdue', open.filter((t) => t.due && t.due < today).sort(byDue)],
    ['Today', open.filter((t) => t.due && differenceInCalendarDays(t.due, today) === 0)],
    ['Upcoming', open.filter((t) => t.due && t.due > today).sort(byDue)],
    ['No date', open.filter((t) => !t.due).sort(byDue)],
  ];

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || !listId) return;
    setBusy(true);
    try {
      await onQuickAdd(text.trim(), listId);
      setText('');
    } finally {
      setBusy(false);
    }
  };

  const row = (t: Task) => {
    const color = listMap.get(t.listId)?.color;
    const overdue = !t.completed && t.due && t.due < today;
    return (
      <li key={t.listId + t.id} className={`task-row${t.completed ? ' done' : ''}${t.parentId ? ' sub' : ''}`}>
        <button
          className="tick"
          role="checkbox"
          aria-checked={t.completed}
          aria-label={t.completed ? `Mark "${t.title}" not done` : `Mark "${t.title}" done`}
          style={{ ['--ev' as string]: color }}
          onClick={() => onToggle(t)}
        />
        <button className="task-body" onClick={() => onOpen(t)}>
          <span className="task-title">{t.title}</span>
          {t.notes && <span className="task-notes">{t.notes}</span>}
          <span className="task-meta">
            {t.due && <span className={overdue ? 'overdue' : ''}>{dueLabel(t.due)}</span>}
            {lists.length > 1 && <span className="task-list" style={{ color }}>{listMap.get(t.listId)?.title}</span>}
          </span>
        </button>
      </li>
    );
  };

  return (
    <aside className="tasks-panel" aria-label="Tasks">
      <div className="tasks-head">
        <h2>Tasks</h2>
        <button className="icon" onClick={onClose} aria-label="Close tasks">×</button>
      </div>
      <form className="quick-add" onSubmit={add}>
        <input placeholder="Add a task" value={text} onChange={(e) => setText(e.target.value)} disabled={busy || !lists.length} aria-label="New task title" />
        {lists.length > 1 && (
          <select value={listId} onChange={(e) => setListId(e.target.value)} aria-label="List">
            {lists.map((l) => (
              <option key={l.id} value={l.id}>{l.title}</option>
            ))}
          </select>
        )}
      </form>
      <div className="tasks-scroll">
        {groups.map(([name, items]) =>
          items.length ? (
            <section key={name}>
              <h3 className={name === 'Overdue' ? 'overdue' : ''}>{name} <span>{items.length}</span></h3>
              <ul>{items.map(row)}</ul>
            </section>
          ) : null,
        )}
        {open.length === 0 && <p className="empty">Nothing to do.</p>}
        {done.length > 0 && (
          <section>
            <button className="done-toggle" onClick={() => setShowDone((s) => !s)}>
              {showDone ? '▾' : '▸'} Completed ({done.length})
            </button>
            {showDone && <ul>{done.map(row)}</ul>}
          </section>
        )}
      </div>
    </aside>
  );
}
