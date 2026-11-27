import { useId, useState } from 'react';

// #69: approve or reject a pending mandatory-course removal with a required response note.
// Used on the request's own page and inside the student's Build schedule tab.
export function MandatoryRemovalDecision({ request, processed, saving, onDecide, confirm }) {
  const [note, setNote] = useState('');
  const [verified, setVerified] = useState(false);
  const noteId = useId();
  async function decide(decision) {
    if (!await confirm({ title: `${decision === 'approved' ? 'Approve' : 'Reject'} removal of ${request.code}?`,
      confirmLabel: decision === 'approved' ? 'Approve removal' : 'Reject request', cancelLabel: 'Keep reviewing',
      destructive: decision === 'rejected',
      message: decision === 'approved'
        ? 'The course will leave the mandatory list and unprocessed schedule. Its group seats will be released. A Ready schedule returns to a private Draft for review.'
        : 'The course will remain mandatory. Your response note will be saved with the request.' })) return;
    if (await onDecide(request, { decision, decisionNote: note.trim(), confirmRestrictedPair: verified })) { setNote(''); setVerified(false); }
  }
  const noteMissing = !note.trim();
  const approveBlocked = processed || !request.reasonType || (request.reasonType === 'restrictedPair' && !verified);
  return <div className="removal-decision">
    <div className="removal-field">
      <label className="form-label" htmlFor={noteId}>Response note to the advisor</label>
      <textarea id={noteId} className="form-input" rows={3} maxLength={1000} value={note} disabled={saving} required
        onChange={(event) => setNote(event.target.value)} placeholder="Explain your decision. The advisor sees this note." />
    </div>
    {request.reasonType === 'restrictedPair' && <label className="removal-verification">
      <input type="checkbox" checked={verified} disabled={saving} onChange={(event) => setVerified(event.target.checked)} />
      <span>I verified that {request.code} and {request.conflictingCourse?.code} form a restricted pair under university policy.</span>
    </label>}
    {!request.reasonType && <p className="student-muted">This older request has no structured removal basis. Reject it with a note so the Advisor can submit an eligible request.</p>}
    <div className="removal-actions">
      <span className="removal-actions-hint">{noteMissing ? 'A note is required to approve or reject.' : ''}</span>
      <button type="button" className="btn-danger" disabled={saving || noteMissing} onClick={() => decide('rejected')}>Reject request</button>
      <button type="button" className="btn-primary" disabled={saving || noteMissing || approveBlocked} onClick={() => decide('approved')}>Approve removal</button>
    </div>
  </div>;
}
