import './AdvisingWork.css';
import { IconButton } from './IconButton.jsx';
import { useState } from 'react';
import { useAdvisingWork } from '../hooks/useAdvisingWork.js';
import { useConfirm } from '../hooks/useConfirm.js';
import { ConfirmDialog } from './ConfirmDialog.jsx';

import { SlotChangePreview } from './SlotChangePreview.jsx';
import { sessionsLabel } from '../utils/scheduleFormat.js';
import { LoadingState } from './LoadingState.jsx';

export function Comparison({ id, resolved }) {
  const { data, error, busy, act, refresh } = useAdvisingWork('slot-requests/' + id + '/alternatives');
  const [replacementSlot, choose] = useState('');
  const [responseNote, note] = useState('');
  const proposed = data?.alternatives.find(slot => slot.id === replacementSlot);
  const approvable = proposed && proposed.remaining > 0 && proposed.clashes.length === 0;
  const { confirm, dialogProps } = useConfirm();
  async function decide(status) {
    if (busy) return;
    if (status === 'rejected' && !(await confirm({
      title: 'Reject this slot-change request?',
      message: 'The student keeps their current slot and sees your response. This cannot be undone.',
      confirmLabel: 'Reject request', cancelLabel: 'Keep reviewing', destructive: true,
    }))) return;
    if (await act('slot-requests/' + id + '/decision','PATCH',{status,replacementSlot,responseNote},'')) resolved(status);
  }
  return <div className="slot-comparison">
    {error && <div className="alert-error" role="alert">{error} <IconButton icon="refresh" label="Retry comparison" size="sm" onClick={refresh} /></div>}
    {!data && !error && <LoadingState label="Loading the comparison…" rows={2} />}
    {data && <>
      <p>Current group {data.current.group} · {data.current.remaining} seats left</p>
      <fieldset><legend>Replacement slots</legend>
        {!data.alternatives.length && <p>No alternatives available.</p>}
        {data.alternatives.map(slot => <label key={slot.id}>
          <input type="radio" name={'replacement-' + id} checked={slot.id === replacementSlot}
            disabled={busy} onChange={() => choose(slot.id)} />
          <span>Group {slot.group} · {sessionsLabel(slot.sessions)} · {slot.remaining} seats left
            {' · '}{slot.clashes.length ? `Clashes with ${slot.clashes.join(', ')}` : 'No clashes'}</span>
        </label>)}
      </fieldset>
      <SlotChangePreview comparison={data} proposed={proposed} />
      {proposed && !approvable && <p role="status" className="form-hint">
        This group cannot be approved because it is {proposed.remaining <= 0 ? 'full' : 'in conflict with an assigned session'}.
      </p>}
    </>}
    {(data || error) && <>
      <label className="form-group"><span className="form-label">Response (optional)</span>
        <input className="form-input" value={responseNote} maxLength={500} onChange={event => note(event.target.value)} /></label>
      <div className="form-actions">
        <button className="btn-danger" type="button" disabled={busy} onClick={() => decide('rejected')}>Reject request</button>
        <button className="btn-primary" type="button" disabled={busy || !approvable} onClick={() => decide('approved')}>Approve replacement</button>
      </div>
    </>}
    <ConfirmDialog {...dialogProps} />
  </div>;
}
export function SlotRequestReview({ student }) {
  const { data, error, refresh } = useAdvisingWork(student + '/slot-requests');
  const [id, open] = useState('');
  const [notice, setNotice] = useState('');
  return <section className="card advising-work"><h2>Pending slot-change requests</h2>{error && <p role="alert">{error} <button onClick={refresh}>Retry</button></p>}
    {!data && !error && <LoadingState label="Loading requests…" />}{notice && <p role="status">{notice}</p>}
    {data?.length === 0 && <p>No pending requests.</p>}{data?.map(r => <div key={r._id}>
      <button className="btn-ghost" onClick={() => open(id === r._id ? '' : r._id)}>{r.offering?.course?.code} · {r.slotType}</button>
      {id === r._id && <><p>Student preference: {r.preferenceNote || 'None'}</p><Comparison id={id} resolved={status => {
        open(''); setNotice('Request ' + status + '.'); refresh(); }}/></>}</div>)}</section>;
}
