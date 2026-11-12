import { useState } from 'react';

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

  if (!isOpen || !request) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!decisionNote.trim()) {
      setError('A response note is required with the decision (#87).');
      return;
    }

    try {
      setLoading(true);
      setError('');
      await onDecisionSubmitted(request.id, decision, decisionNote.trim());
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to submit decision.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <span className="badge badge-butter">Sprint 2 · #87</span>
            <h2 style={{ marginTop: '4px' }}>Coordinator Request Decision</h2>
          </div>
          <button type="button" className="btn-ghost btn-sm" onClick={onClose}>✕</button>
        </div>

        {error && <div className="alert-error" style={{ margin: '16px 0' }}>{error}</div>}

        <div className="card-blush" style={{ padding: '16px', borderRadius: 'var(--radius-input)', margin: '16px 0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
            <span>Requested Hours: <strong>{request.totalHours} hrs</strong></span>
            <span>Total Cost: <strong>{request.totalAmountEgp ?? (request.totalAmount / 100)} EGP</strong></span>
          </div>
          <div style={{ fontSize: '13px', color: 'var(--muted)' }}>
            Courses: {(request.items ?? []).map((i) => `${i.code} (${i.hours}h · ${i.kind})`).join(', ')}
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <span className="form-label">Decision</span>
            <div style={{ display: 'flex', gap: '12px', marginTop: '6px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                <input
                  type="radio"
                  name="decision"
                  value="approved"
                  checked={decision === 'approved'}
                  onChange={() => setDecision('approved')}
                />
                <span className="badge badge-sage">Approve Request</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                <input
                  type="radio"
                  name="decision"
                  value="rejected"
                  checked={decision === 'rejected'}
                  onChange={() => setDecision('rejected')}
                />
                <span className="badge badge-coral" style={{ color: 'var(--coral)' }}>Reject Request</span>
              </label>
            </div>
          </div>

          <div className="form-group" style={{ marginTop: '16px' }}>
            <label htmlFor="decisionNote" className="form-label">Response Note (Required)</label>
            <textarea
              id="decisionNote"
              rows={3}
              className="form-input"
              style={{ width: '100%', resize: 'vertical' }}
              placeholder="Provide a rationale for the approval or rejection (e.g. eligibility confirmed, within limits)..."
              value={decisionNote}
              onChange={(e) => setDecisionNote(e.target.value)}
              required
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '20px' }}>
            <button type="button" className="btn-ghost" onClick={onClose} disabled={loading}>
              Cancel
            </button>
            <button
              type="submit"
              className={decision === 'approved' ? 'btn-primary' : 'btn-danger'}
              disabled={loading || !decisionNote.trim()}
            >
              {loading ? 'Submitting...' : `Confirm ${decision === 'approved' ? 'Approval' : 'Rejection'}`}
            </button>
          </div>
        </form>
      </div>

      <style>{`
        .modal-backdrop {
          position: fixed;
          inset: 0;
          background: rgba(43, 33, 48, 0.4);
          backdrop-filter: blur(2px);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 1100;
          padding: 16px;
        }
        .modal-card {
          background: var(--paper);
          border-radius: var(--radius-card);
          box-shadow: var(--shadow-deep);
          border: 1px solid var(--line);
          width: 100%;
          max-width: 520px;
          padding: 24px;
        }
        .modal-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          border-bottom: 1px solid var(--line);
          padding-bottom: 16px;
        }
      `}</style>
    </div>
  );
}
