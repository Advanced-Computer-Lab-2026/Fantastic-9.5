import { formatSlotTime, SLOT_STATES } from '../utils/officeHoursFormat.js';
import './MetroLine.css';
import './SlotMetroLine.css';

// Office hours as a metro line (#98): one stop per slot, in time order, on the MetroLine styling.
// `stops` are { id, startsAt, endsAt, state, clickable?, detail? } where `state` is one of SLOT_STATES:
// free | booked | tutorial | locked | other | mine | past. `selected` is an array of selected stop ids.
// Clickable stops are buttons and call `onStopClick(stop, event)`; the rest are dimmed and say why.
export function SlotMetroLine({ stops, selected = [], onStopClick, label = 'Office hours' }) {
  return (
    <div className="metro slot-metro" role="region" aria-label={label} tabIndex={0}>
      <ol className="metro-line">
        {stops.map((stop, index) => {
          const state = SLOT_STATES[stop.state] ?? SLOT_STATES.free;
          const isSelected = selected.includes(stop.id);
          const classes = ['metro-stop', `slot-stop-${stop.state}`, isSelected && 'slot-stop-selected',
            index === stops.length - 1 && 'slot-stop-last', !stop.clickable && 'slot-stop-static'].filter(Boolean).join(' ');
          const time = formatSlotTime(stop.startsAt);
          const name = `${time} to ${formatSlotTime(stop.endsAt)}, ${state.label}${stop.detail ? `, ${stop.detail}` : ''}`;
          const body = <>
            <span className="metro-dot" aria-hidden="true">{state.mark}</span>
            <span className="slot-stop-time">{time}</span>
            <span className="slot-stop-state">{state.label}</span>
            {stop.detail && <span className="metro-reason">{stop.detail}</span>}
          </>;
          return (
            <li key={stop.id} className={classes}>
              {stop.clickable
                ? <button type="button" className="metro-stop-button" aria-pressed={isSelected} aria-label={name}
                  onClick={(event) => onStopClick?.(stop, event)}>{body}</button>
                : <span className="metro-stop-button" role="img" aria-label={name}>{body}</span>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
