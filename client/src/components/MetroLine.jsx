import { Icon } from './Icon.jsx';
import { EXIT_EXAM_STATUS, seasonLabel } from '../utils/graduationPlanFormat.js';
import './MetroLine.css';

// The exit-exam bypass (#108, #109): a dashed track that leaves the line at the first stop and rejoins it at
// Graduation, so the single failed course an exam would replace skips every term. Its station is a circle with the
// course code; it stays in view while the line scrolls. `branch` is
// { code, status: 'none' | 'pending' | 'approved' | 'rejected', active?, actionLabel?, onClick? }; on the planner the
// click selects the course for placing.
function ExitExamBypass({ branch }) {
  const status = EXIT_EXAM_STATUS[branch.status] ?? EXIT_EXAM_STATUS.none;
  const [subject, ...number] = branch.code.split(' ');
  const name = `Exit exam for ${branch.code}, ${status.label}${branch.actionLabel ? `, ${branch.actionLabel}` : ''}`;
  const station = <>
    <span className="metro-bypass-circle" aria-hidden="true">
      <span>{subject}</span><strong>{number.join(' ')}</strong>
      <span className="metro-bypass-badge"><Icon name={status.icon} size={12} /></span>
    </span>
    <span className="metro-bypass-label" aria-hidden="true">Exit exam · {status.label}</span>
  </>;
  return (
    <div className={`metro-bypass metro-branch-${branch.status}${branch.active ? ' metro-branch-active' : ''}`}>
      <span className="metro-bypass-path" aria-hidden="true" />
      <div className="metro-bypass-station">
        {branch.onClick
          ? <button type="button" className="metro-bypass-button" aria-pressed={Boolean(branch.active)} aria-label={name}
            onClick={branch.onClick}>{station}</button>
          : <span className="metro-bypass-button" role="img" aria-label={name}>{station}</span>}
      </div>
    </div>
  );
}

// A graduation plan as a metro line (#103, #110, #114): one stop per upcoming term, ending at Graduation.
// `stops` are { key, academicYear, season, hours, cap?, count, state?, reason? } where `state` is
// 'accept' | 'blocked' | 'here' while a course is being placed. Clicking a stop calls `onStopClick`.
// `branch` adds the exit-exam bypass under the line.
export function MetroLine({ stops, activeKey, onStopClick, graduationDetail, branch, label = 'Graduation plan line' }) {
  return (
    <div className="metro" role="region" aria-label={label} tabIndex={0}>
      <div className="metro-track">
        <ol className="metro-line">
          {stops.map((stop) => {
            const active = stop.key === activeKey;
            const classes = ['metro-stop', active && 'metro-stop-active', stop.state && `metro-stop-${stop.state}`,
              stop.count > 0 && 'metro-stop-used'].filter(Boolean).join(' ');
            const name = `${seasonLabel(stop.season)} ${stop.academicYear}`;
            const hours = stop.cap == null ? `${stop.hours} cr` : `${stop.hours} / ${stop.cap} cr`;
            return (
              <li key={stop.key} className={classes}>
                <button type="button" className="metro-stop-button" aria-pressed={active}
                  aria-label={`${name}, ${stop.count} course${stop.count === 1 ? '' : 's'}, ${hours}${stop.reason ? `, ${stop.reason}` : ''}`}
                  onClick={() => onStopClick(stop.key)}>
                  <span className="metro-dot" aria-hidden="true">{stop.count || ''}</span>
                  <span className={`metro-season metro-season-${stop.season}`} title={seasonLabel(stop.season)}>
                    <Icon name={stop.season} size={20} /></span>
                  <span className="metro-year">{stop.academicYear}</span>
                  <span className={`metro-hours${stop.cap != null && stop.hours > stop.cap ? ' metro-over' : ''}`}>{hours}</span>
                  {stop.reason && <span className="metro-reason">{stop.reason}</span>}
                </button>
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
        {branch && <ExitExamBypass branch={branch} />}
      </div>
    </div>
  );
}
