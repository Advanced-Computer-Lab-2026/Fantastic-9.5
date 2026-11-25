import { useEffect, useId, useRef, useState } from 'react';
import { Icon } from './Icon.jsx';
import { seasonLabel, seasonsLabel, termLabel } from '../utils/graduationPlanFormat.js';
import { acceptingStops } from '../utils/planRules.js';

const SEASONS = ['winter', 'spring', 'summer'];

// Picker behind an empty elective seat: lists only electives that some stop accepts right now (offered then,
// prerequisites placed earlier, room in the cap), searchable and filterable by season or the active stop.
// Choosing a stop places the course there. Built on <dialog>, like ConfirmDialog, so Escape closes it.
export function ElectiveSeatPicker({ open, index, plan, activeKey, onPlace, onClose }) {
  const ref = useRef(null);
  const [search, setSearch] = useState('');
  const [season, setSeason] = useState('');
  const [fitsActive, setFitsActive] = useState(false);
  const searchId = useId();
  const seasonId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const text = search.trim().toLowerCase();
  const activeStop = index.stopByKey.get(activeKey);
  const eligible = open ? index.electives
    .filter((course) => !plan.assignments[course.id])
    .map((course) => ({ course, stops: acceptingStops(index, plan, course) }))
    .filter(({ stops }) => stops.length) : [];
  const shown = eligible.filter(({ course, stops }) => (!text || `${course.code} ${course.name}`.toLowerCase().includes(text))
    && (!season || course.offeringSeasons.includes(season))
    && (!fitsActive || stops.some((stop) => stop.key === activeKey)));

  return (
    <dialog ref={ref} className="seat-picker" aria-labelledby="seat-picker-title"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === ref.current) onClose(); }}>
      {open && (
        <>
          <div className="seat-picker-heading">
            <h3 id="seat-picker-title">Choose an elective</h3>
            <button type="button" className="btn-ghost btn-sm btn-icon" aria-label="Close" title="Close" onClick={onClose}>
              <Icon name="close" /></button>
          </div>
          <p className="planner-muted">Only electives that fit at least one stop right now are listed.</p>
          <div className="seat-picker-filters">
            <label className="visually-hidden" htmlFor={searchId}>Search electives</label>
            <input id={searchId} type="search" className="form-input" placeholder="Search code or name" autoFocus
              value={search} onChange={(event) => setSearch(event.target.value)} />
            <label className="visually-hidden" htmlFor={seasonId}>Offered in</label>
            <select id={seasonId} className="form-input" value={season} onChange={(event) => setSeason(event.target.value)}>
              <option value="">Any season</option>
              {SEASONS.map((value) => <option key={value} value={value}>Offered in {seasonLabel(value)}</option>)}
            </select>
            {activeStop && (
              <label className="seat-picker-check">
                <input type="checkbox" checked={fitsActive} onChange={(event) => setFitsActive(event.target.checked)} />
                Fits {termLabel(activeStop)}
              </label>
            )}
          </div>
          <p className="planner-muted" role="status">{shown.length} of {eligible.length} eligible electives</p>
          {shown.length === 0
            ? <p className="planner-notice">{eligible.length
              ? 'No elective matches these filters. Clear the search or season.'
              : 'No elective fits any stop right now. Free some credit hours or unlock a stop.'}</p>
            : (
              <ul className="seat-picker-list">
                {shown.map(({ course, stops }) => (
                  <li key={course.id}>
                    <div><strong>{course.code}</strong> {course.name}
                      <span className="planner-muted"> · {course.creditHours} cr · {seasonsLabel(course.offeringSeasons)}</span></div>
                    <div className="seat-picker-stops" aria-label={`Place ${course.code} in`}>
                      {stops.map((stop) => (
                        <button key={stop.key} type="button" className={`btn-sm ${stop.key === activeKey ? 'btn-primary' : 'btn-ghost'}`}
                          onClick={() => onPlace(course.id, stop.key)}>{termLabel(stop)}</button>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            )}
        </>
      )}
    </dialog>
  );
}
