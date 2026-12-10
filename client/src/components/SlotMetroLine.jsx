import { formatSlotTime, SLOT_STATES } from '../utils/officeHoursFormat.js';
import './MetroLine.css';
import './SlotMetroLine.css';

export function SlotMetroLine({ stops, selected = [], onStopClick, label = 'Office hours' }) {
  return <div className="metro slot-metro" role="region" tabIndex={0} aria-label={label}>
    <ol className="metro-line">
      {stops.map((stop) => {
        const active = selected.includes(stop.id);
        const state = SLOT_STATES[stop.state];
        const time = formatSlotTime(stop.startsAt);
        const content = <>
          <span className="metro-dot" aria-hidden="true">{active ? '✓' : state.mark}</span>
          <strong>{time}</strong>
          <span className="metro-hours">{active ? 'Selected' : state.label}</span>
          {stop.detail && <span className="metro-reason">{stop.detail}</span>}
        </>;
        return <li key={stop.id} className={`metro-stop slot-stop-${stop.state} ${active ? 'metro-stop-active' : ''}`}>
          {stop.clickable
            ? <button type="button" className="metro-stop-button" aria-pressed={active}
              aria-label={`${time} to ${formatSlotTime(stop.endsAt)}, ${state.label}${stop.detail ? ', ' + stop.detail : ''}`}
              onClick={(event) => onStopClick(stop, event)}>{content}</button>
            : <span className="metro-stop-button">{content}</span>}
        </li>;
      })}
    </ol>
  </div>;
}
