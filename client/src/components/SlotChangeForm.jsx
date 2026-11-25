import './AdvisingWork.css';
import { useState } from 'react';
import { useAdvisingWork } from '../hooks/useAdvisingWork.js';

export function SlotChangeForm({ courses }) {
  const [slot, select] = useState('');
  const [note, setNote] = useState('');
  const { act, busy, notice, error } = useAdvisingWork(null);
  const options = courses.flatMap(c => c.groups.map(g => ({ offering: c.offering, currentSlot: g.id, slotType: g.type,
    label: c.code + ' · ' + g.type + ' group ' + g.groupNumber })));
  async function submit(e) {
    e.preventDefault();
    const selected = options.find(o => o.currentSlot === slot);
    if (!selected) return;
    if (await act('me/slot-requests','POST',{ offering: selected.offering, currentSlot: slot, slotType: selected.slotType,
      preferenceNote: note },'Request submitted. Your current slot stays assigned until approval.')) { select(''); setNote(''); }
  }
  return <form className="card advising-work no-print" onSubmit={submit}><h2>Request a slot change</h2><a href="#slotRequests" className="btn-ghost">View my requests</a>
    <label>Current slot <select required value={slot} onChange={e => select(e.target.value)}><option value="">Select a slot</option>
      {options.map(o => <option key={o.currentSlot} value={o.currentSlot}>{o.label}</option>)}</select></label>
    <label>Preferred group or day (optional) <input maxLength={500} value={note} onChange={e => setNote(e.target.value)} /></label>
    <button className="btn-primary" disabled={busy || !slot}>Submit request</button>
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}</form>;
}
