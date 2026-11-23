import './AdvisingWork.css';
import { IconButton } from './IconButton.jsx';
import { useState } from 'react';
import { useAdvisingWork } from '../hooks/useAdvisingWork.js';

const time = minute => String(Math.floor(minute / 60)).padStart(2,'0') + ':' + String(minute % 60).padStart(2,'0');
const describe = slot => 'Group ' + slot.group + ' · ' + slot.sessions.map(s => s.day + ' ' + time(s.startMinute) + '–' + time(s.endMinute) + ' ' + s.room).join(', ');

export function Comparison({ id, resolved }) {
  const { data, error, busy, act, refresh } = useAdvisingWork('slot-requests/' + id + '/alternatives');
  const [replacementSlot, choose] = useState('');
  const [responseNote, note] = useState('');
  async function decide(status) {
    if (await act('slot-requests/' + id + '/decision','PATCH',{status,replacementSlot,responseNote},'')) resolved(status);
  }
  return <div>{error && <p role="alert">{error} <IconButton icon="refresh" label="Refresh slot requests" size="sm" onClick={refresh} /></p>}
    {!data && !error && <p>Loading comparison…</p>}
    {data && <><p>Current: {describe(data.current)} · {data.current.remaining} seats left</p>
      <fieldset><legend>Replacement slots</legend>{!data.alternatives.length && <p>No alternatives available.</p>}
        {data.alternatives.map(s => <label key={s.id}><input type="radio" name={'replacement-' + id} checked={s.id === replacementSlot}
          disabled={busy || !s.remaining || Boolean(s.clashes.length)} onChange={() => choose(s.id)} /> {describe(s)} · {s.remaining} seats left · {s.clashes.join(', ') || 'No clashes'}</label>)}</fieldset></>}
    {(data || error) && <>
      <label>Response (optional) <input value={responseNote} maxLength={500} onChange={e => note(e.target.value)} /></label>
      <button className="btn-primary" disabled={busy || !data || !replacementSlot} onClick={() => decide('approved')}>Approve replacement</button>
      <button className="btn-ghost" disabled={busy} onClick={() => decide('rejected')}>Reject request</button></>}</div>;
}
export function SlotRequestReview({ student }) {
  const { data, error, refresh } = useAdvisingWork(student + '/slot-requests');
  const [id, open] = useState('');
  const [notice, setNotice] = useState('');
  return <section className="card advising-work"><h2>Pending slot-change requests</h2>{error && <p role="alert">{error} <button onClick={refresh}>Retry</button></p>}
    {!data && !error && <p>Loading requests…</p>}{notice && <p role="status">{notice}</p>}
    {data?.length === 0 && <p>No pending requests.</p>}{data?.map(r => <div key={r._id}>
      <button className="btn-ghost" onClick={() => open(id === r._id ? '' : r._id)}>{r.offering?.course?.code} · {r.slotType}</button>
      {id === r._id && <><p>Student preference: {r.preferenceNote || 'None'}</p><Comparison id={id} resolved={status => {
        open(''); setNotice('Request ' + status + '.'); refresh(); }}/></>}</div>)}</section>;
}
