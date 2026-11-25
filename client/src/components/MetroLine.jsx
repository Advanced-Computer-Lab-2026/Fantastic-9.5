import { Icon } from './Icon.jsx';
import { seasonLabel } from '../utils/graduationPlanFormat.js';
import './MetroLine.css';

function Padlock({ locked }) {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
      <rect x="3" y="7" width="10" height="7" rx="1.5" fill="currentColor" />
      <path d={locked ? 'M5 7V5a3 3 0 0 1 6 0v2' : 'M5 7V5a3 3 0 0 1 5.6-1.5'} fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

// A graduation plan as a metro line (#103, #110, #114): one stop per upcoming term, ending at Graduation.
// `stops` are { key, academicYear, season, hours, cap?, count, locked?, state?, reason? } where `state` is
// 'accept' | 'blocked' | 'here' while a course is being placed. Without `onToggleLock` the line is read-only
// apart from choosing which stop to show.
export function MetroLine({ stops, activeKey, onStopClick, onToggleLock, graduationDetail, label = 'Graduation plan line' }) {
  return (
    <div className="metro" role="region" aria-label={label} tabIndex={0}>
      <ol className="metro-line">
        {stops.map((stop) => {
          const active = stop.key === activeKey;
          const classes = ['metro-stop', active && 'metro-stop-active', stop.state && `metro-stop-${stop.state}`,
            stop.locked && 'metro-stop-locked', stop.count > 0 && 'metro-stop-used'].filter(Boolean).join(' ');
          const name = `${seasonLabel(stop.season)} ${stop.academicYear}`;
          const hours = stop.cap == null ? `${stop.hours} cr` : `${stop.hours} / ${stop.cap} cr`;
          return (
            <li key={stop.key} className={classes}>
              <button type="button" className="metro-stop-button" aria-pressed={active}
                aria-label={`${name}, ${stop.count} course${stop.count === 1 ? '' : 's'}, ${hours}${stop.locked ? ', locked' : ''}${stop.reason ? `, ${stop.reason}` : ''}`}
                onClick={() => onStopClick(stop.key)}>
                <span className="metro-dot" aria-hidden="true">{stop.count || ''}</span>
                <span className={`metro-season metro-season-${stop.season}`} title={seasonLabel(stop.season)}>
                  <Icon name={stop.season} size={20} /></span>
                <span className="metro-year">{stop.academicYear}</span>
                <span className={`metro-hours${stop.cap != null && stop.hours > stop.cap ? ' metro-over' : ''}`}>{hours}</span>
                {stop.reason && <span className="metro-reason">{stop.reason}</span>}
              </button>
              {onToggleLock && (
                <button type="button" className="metro-lock" aria-pressed={Boolean(stop.locked)}
                  aria-label={`${stop.locked ? 'Unlock' : 'Lock'} ${name}`} title={stop.locked ? 'Unlock stop' : 'Lock stop'}
                  onClick={() => onToggleLock(stop.key)}>
                  <Padlock locked={stop.locked} />
                </button>
              )}
            </li>
          );
        })}
        <li className="metro-stop metro-terminal">
          <span className="metro-stop-button">
            <span className="metro-dot" aria-hidden="true"><Icon name="graduation" size={18} /></span>
            <span className="visually-hidden">Graduation</span>
            <span className="metro-year">{graduationDetail}</span>
          </span>
        </li>
      </ol>
    </div>
  );
}
