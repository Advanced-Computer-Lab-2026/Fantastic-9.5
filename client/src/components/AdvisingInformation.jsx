import './AdvisingWork.css';
import { IconButton } from './IconButton.jsx';
import { useState } from 'react';
import { useAdvisingWork } from '../hooks/useAdvisingWork.js';
import { statusTone } from '../utils/pendingWork.js';
import { capitalize } from '../utils/scheduleFormat.js';
import { Select } from './Select.jsx';
import { LoadingState } from './LoadingState.jsx';

// #15 assigned advisor and #59 advising reason, credit-hour allowance, schedule status and bachelor-project
// eligibility, as one advising group of label/value pairs. Only rendered for advising students.
export function AdvisingInformation({ student, canEdit, advisor }) {
  const { data, error, busy, notice, act, refresh } = useAdvisingWork(student + '/advising-info');
  const [season, setSeason] = useState('');
  return <section className="card student-detail-section advising-info" aria-labelledby="advising-info-heading">
    <h3 id="advising-info-heading">Advising</h3>
    {error && <div className="alert-error advising-info-error" role="alert"><p>{error}</p>
      <IconButton icon="refresh" label="Refresh advising information" size="sm" onClick={refresh} /></div>}
    {notice && <p className="alert-success" role="status">{notice}</p>}
    <dl className="student-detail-items">
      <div className="student-detail-item">
        <dt>Assigned advisor</dt>
        <dd>{advisor ? <>{advisor.fullName}<span className="detail-sub">{advisor.email}</span></> : 'No advisor assigned yet'}</dd>
      </div>
      {data && <>
        <div className="student-detail-item"><dt>Advising reason</dt><dd>{data.reason}</dd></div>
        <div className="student-detail-item"><dt>Credit-hour allowance</dt>
          <dd>{data.allowedHours !== null && data.allowedHours !== undefined ? `${data.allowedHours} credit hours` : 'Not specified for this semester'}
            {data.standardHours && data.allowedHours !== data.standardHours && <span className="detail-sub">Standard {data.standardHours}, reduced for probation</span>}</dd></div>
        <div className="student-detail-item"><dt>Schedule status</dt>
          <dd><span className={`journey-chip journey-chip-${statusTone(data.status)}`}>{data.status}</span>
            {data.blockingStep && <span className="detail-sub">Next step: {data.blockingStep}</span>}</dd></div>
        <div className="student-detail-item"><dt>Bachelor project</dt>
          <dd><span className={`badge ${data.eligible ? 'badge-mint' : 'badge-cloud'}`}>{data.eligible ? 'Eligible' : 'Not eligible'}</span>
            {data.season && <span className="detail-sub">Project season: {capitalize(data.season)}</span>}</dd></div>
      </>}
    </dl>
    {!data && !error && <LoadingState label="Loading advising information…" />}
    {data?.reasons?.length > 0 && <div className="advising-info-reasons">
      <h4>{data.eligible ? 'Eligibility notes' : 'Why not eligible'}</h4>
      <ul>{data.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
    </div>}
    {data && canEdit && data.eligible && data.editable && <form className="advising-info-project" onSubmit={e => { e.preventDefault(); act(student + '/bachelor-project', 'PUT', { season: season || data.season || 'winter' }, 'Bachelor project saved.'); }}>
      <label className="form-group"><span className="form-label">Project season</span>
        <Select value={season || data.season || 'winter'} onChange={setSeason}
          options={[{ value: 'winter', label: 'Winter' }, { value: 'spring', label: 'Spring' }]} /></label>
      <p className="form-hint">Up to two core and two designated humanities courses may accompany the project after extra-hours approval and settlement.</p>
      <button className="btn-primary" disabled={busy}>Save bachelor project</button>
    </form>}
  </section>;
}
