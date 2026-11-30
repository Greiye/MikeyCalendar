import { addMonths, format, isSameDay, isSameMonth, isToday } from 'date-fns';
import { useEffect, useState } from 'react';
import { visibleRange } from '../lib/layout';

export function MiniMonth({ selected, onPick }: { selected: Date; onPick: (d: Date) => void }) {
  const [month, setMonth] = useState(selected);
  useEffect(() => setMonth(selected), [selected]);
  const { days } = visibleRange('month', month);
  return (
    <div className="mini">
      <div className="mini-head">
        <span>{format(month, 'MMMM yyyy')}</span>
        <button className="icon" onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month">‹</button>
        <button className="icon" onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month">›</button>
      </div>
      <div className="mini-grid">
        {days.slice(0, 7).map((d) => (
          <span key={'h' + d.toISOString()} className="mini-dow">{format(d, 'EEEEE')}</span>
        ))}
        {days.map((d) => (
          <button
            key={d.toISOString()}
            className={`mini-day${isSameMonth(d, month) ? '' : ' muted'}${isToday(d) ? ' today' : ''}${isSameDay(d, selected) ? ' sel' : ''}`}
            onClick={() => onPick(d)}
          >
            {format(d, 'd')}
          </button>
        ))}
      </div>
    </div>
  );
}
