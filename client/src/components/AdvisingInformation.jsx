import './AdvisingWork.css';
import { IconButton } from './IconButton.jsx';
import { useState } from 'react';
import { useAdvisingWork } from '../hooks/useAdvisingWork.js';

export function AdvisingInformation({ student, canEdit }) {
  const { data, error, busy, notice, act, refresh } = useAdvisingWork(student + '/advising-info');
  const [season, setSeason] = useState('');
  return <section className="card advising-work"><h2>Advising information</h2>
    {error && <p role="alert">{error} <IconButton icon="refresh" label="Refresh advising information" size="sm" onClick={refresh} /></p>}
    {notice && <p role="status">{notice}</p>}
    {!data && !error && <p role="status">Loading advising information…</p>}
    {data && <><p>Advising reason: {data.reason}</p><p>Credit-hour allowance: {data.allowedHours ?? 'Not specified for this semester'}</p>
      <p>Schedule status: {data.status} · {data.blockingStep}</p><p>Bachelor project: {data.eligible ? 'Eligible' : 'Not eligible'}</p>
      {data.reasons.map(reason => <p key={reason}>{reason}</p>)}
      {data.season && <p>Selected season: {data.season}</p>}
      {canEdit && data.eligible && data.editable && <form onSubmit={e => { e.preventDefault(); act(student + '/bachelor-project','PUT',{ season: season || data.season || 'winter' },'Bachelor project saved.'); }}>
        <label>Project season <select value={season || data.season || 'winter'} onChange={e => setSeason(e.target.value)}><option value="winter">Winter</option><option value="spring">Spring</option></select></label>
        <p>Up to two core and two designated humanities courses may accompany the project after extra-hours approval and settlement.</p>
        <button className="btn-primary" disabled={busy}>Save bachelor project</button></form>}</>}
  </section>;
}
