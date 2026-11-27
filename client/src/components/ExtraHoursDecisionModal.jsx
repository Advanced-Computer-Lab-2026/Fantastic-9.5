import { useState } from 'react';
import { Modal } from './Modal.jsx';
import { FieldError } from './FieldError.jsx';
import { invalidProps } from '../utils/fieldErrors.js';
import { formatExtraHoursCost } from '../utils/extraHoursRequestFormat.js';
import './ExtraHoursModals.css';

const NOTE_ERROR_ID = 'extra-hours-decision-note-error';

// #87: the Coordinator approves or rejects an extra-hours request with a required response note.
// Choosing "Reject" and pressing "Confirm rejection" is the explicit confirmation step.
export function ExtraHoursDecisionModal({
  isOpen,
  onClose,
  request,
  onDecisionSubmitted,
}) {
  const [decision, setDecision] = useState('approved');
  const [decisionNote, setDecisionNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [noteError, setNoteError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    if (!decisionNote.trim()) {
      setNoteError('Write a response note explaining the decision.');
      return;
    }

    try {
      setLoading(true);
      setError('');
      await onDecisionSubmitted(request.id, decision, decisionNote.trim());
      onClose();
    } catch (err) {
      setError(err.message || 'The decision could not be saved. Try again.');
    } finally {
      setLoading(false);
    }
  };

  const total = request?.totalAmount != null
    ? formatExtraHoursCost(request.totalAmount)
    : formatExtraHoursCost(Math.round((request?.totalAmountEgp ?? 0) * 100));

  return (
    <Modal open={Boolean(isOpen && request)} title="Decide on extra credit hours" onClose={onClose} busy={loading}>
      {error && <div className="alert-error" role="alert">{error}</div>}
      {request && <>
        <dl className="eh-allowance">
          <div><dt>Requested</dt><dd>{request.totalHours} hours</dd></div>
          <div><dt>Total cost</dt><dd>{total}</dd></div>
          <p className="eh-allowance-note eh-decision-courses">
            {(request.items ?? []).map((i) => `${i.code} (${i.hours} hours, ${i.kind === 'repeated' ? 'repeated' : 'new'})`).join(' · ')}
          </p>
        </dl>

        <form className="app-modal-body-form" onSubmit={handleSubmit} noValidate>
          <fieldset className="eh-decision-options">
            <legend className="form-label">Decision</legend>
            <label className="eh-decision-option">
              <input type="radio" name="decision" value="approved" checked={decision === 'approved'}
                onChange={() => setDecision('approved')} />
              Approve
            </label>
            <label className="eh-decision-option">
              <input type="radio" name="decision" value="rejected" checked={decision === 'rejected'}
                onChange={() => setDecision('rejected')} />
              Reject
            </label>
          </fieldset>

          <div className="form-group">
            <label htmlFor="decisionNote" className="form-label">Response note</label>
            <textarea
              id="decisionNote"
              rows={3}
              className="form-input"
              placeholder="For example: within the final-year limit"
              value={decisionNote}
              onChange={(e) => { setDecisionNote(e.target.value); setNoteError(''); }}
              {...invalidProps(NOTE_ERROR_ID, noteError)}
            />
            <FieldError id={NOTE_ERROR_ID}>{noteError}</FieldError>
          </div>

          <div className="modal-actions">
            <button type="button" className="btn-ghost" onClick={onClose} disabled={loading}>Cancel</button>
            <button type="submit" className={decision === 'approved' ? 'btn-primary' : 'btn-danger-solid'} disabled={loading}>
              {loading ? 'Saving…' : decision === 'approved' ? 'Confirm approval' : 'Confirm rejection'}
            </button>
          </div>
        </form>
      </>}
    </Modal>
  );
}
