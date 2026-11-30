import { format } from 'date-fns';
import type { CSSProperties } from 'react';
import type { CalEvent, Task } from '../lib/types';
import type { Segment } from '../lib/layout';

interface Props {
  seg: Segment;
  color?: string;
  style?: CSSProperties;
  showTime?: boolean;
  onClick: (e: CalEvent) => void;
  onTaskToggle: (t: Task) => void;
}

/** A horizontal all-day / multi-day bar, or a task chip when the item is a task. */
export function Bar({ seg, color, style, showTime, onClick, onTaskToggle }: Props) {
  const e = seg.event;
  const t = e.task;
  const cls = [
    'bar',
    seg.continuesBefore && 'cont-l',
    seg.continuesAfter && 'cont-r',
    t && 'task',
    t?.completed && 'done',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <button
      className={cls}
      style={{ ...style, ['--ev' as string]: color }}
      onClick={(ev) => {
        ev.stopPropagation();
        onClick(e);
      }}
      title={t ? `Task: ${e.title}` : e.title}
    >
      {t && (
        <span
          role="checkbox"
          aria-checked={t.completed}
          aria-label={t.completed ? 'Mark not done' : 'Mark done'}
          className="tick"
          onClick={(ev) => {
            ev.stopPropagation();
            onTaskToggle(t);
          }}
        />
      )}
      {showTime && !e.allDay && <span className="chip-time">{format(e.start, 'h:mmaaaaa')}</span>}
      <span className="bar-title">{e.title}</span>
    </button>
  );
}
