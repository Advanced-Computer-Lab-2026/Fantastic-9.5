import { useState } from 'react';

export function MandatoryRemovalDecision({ request, processed, saving, onDecide, confirm }) {
  const [note, setNote] = useState('');
  const [verified, setVerified] = useState(false);
  async function decide(decision) {
    if (!await confirm({ title: `${decision === 'approved' ? 'Approve' : 'Reject'} removal of ${request.code}?`,
      confirmLabel: decision === 'approved' ? 'Approve removal' : 'Reject request', cancelLabel: 'Keep reviewing',
      message: decision === 'approved'
        ? 'The course will leave the mandatory list and unprocessed schedule. Its group seats will be released. A Ready schedule returns to a private Draft for review.'
        : 'The course will remain mandatory. Your response note will be saved with the request.' })) return;
    if (await onDecide(request, { decision, decisionNote: note.trim(), confirmRestrictedPair: verified })) { setNote(''); setVerified(false); }
  }
  return <div className="removal-decision">
    <label className="removal-field"><span className="form-label">Response note (required)</span>
      <textarea className="form-input" rows={2} maxLength={1000} value={note} disabled={saving}
        onChange={(event) => setNote(event.target.value)} placeholder="Explain the decision for the Advisor." />
    </label>
    {request.reasonType === 'restrictedPair' && <label className="removal-verification">
      <input type="checkbox" checked={verified} disabled={saving} onChange={(event) => setVerified(event.target.checked)} />
      <span>I verified that {request.code} and {request.conflictingCourse?.code} form a restricted pair under university policy.</span>
    </label>}
    {!request.reasonType && <p className="student-muted">This older request has no structured removal basis. Reject it with a note so the Advisor can submit an eligible request.</p>}
    <div className="removal-actions">
      <button type="button" className="btn-primary" disabled={saving || processed || !note.trim() || !request.reasonType || request.reasonType === 'restrictedPair' && !verified} onClick={() => decide('approved')}>Approve removal</button>
      <button type="button" className="btn-ghost" disabled={saving || !note.trim()} onClick={() => decide('rejected')}>Reject request</button>
    </div>
  </div>;
}
