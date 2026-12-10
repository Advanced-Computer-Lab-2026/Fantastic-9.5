import { formatSlotTime, SLOT_STATES } from '../utils/officeHoursFormat.js';
import './SlotGrid.css';

const MAX_PER_ROW = 8;

// Office hours as a grid of time chips (#98), in time order; the colour says the state.
// `stops` are { id, startsAt, endsAt, state, clickable?, detail? } where `state` is one of SLOT_STATES:
// free | booked | tutorial | locked | other | mine | past. `selected` is an array of selected ids.
// Clickable chips are buttons and call `onStopClick(stop, event)`; the rest are plain and say why.
export function SlotGrid({ stops, selected = [], onStopClick, label = 'Office hours' }) {
  // Even rows: at most 8 chips a row, spread so the last row is never a lone chip (12 → 6 + 6, 10 → 5 + 5).
  const columns = Math.max(1, Math.ceil(stops.length / Math.ceil(stops.length / MAX_PER_ROW)));
  return (
    <ul className="slot-grid" aria-label={label} style={{ '--slot-columns': columns }}>
      {stops.map((stop) => {
        const state = SLOT_STATES[stop.state] ?? SLOT_STATES.free;
        const isSelected = selected.includes(stop.id);
        const classes = ['slot-chip', `slot-chip-${stop.state}`, isSelected && 'slot-chip-selected'].filter(Boolean).join(' ');
        const time = formatSlotTime(stop.startsAt);
        const body = <>
          <span className="slot-chip-time">{time}</span>
          <span className="slot-chip-state">{isSelected ? 'Selected' : state.label}</span>
          {stop.detail && <span className="slot-chip-detail" title={stop.detail}>{stop.detail}</span>}
        </>;
        return (
          <li key={stop.id}>
            {stop.clickable
              ? <button type="button" className={classes} aria-pressed={isSelected}
                aria-label={`${time} to ${formatSlotTime(stop.endsAt)}, ${state.label}${stop.detail ? `, ${stop.detail}` : ''}`}
                onClick={(event) => onStopClick?.(stop, event)}>{body}</button>
              : <span className={classes}>{body}</span>}
          </li>
        );
      })}
    </ul>
  );
}
