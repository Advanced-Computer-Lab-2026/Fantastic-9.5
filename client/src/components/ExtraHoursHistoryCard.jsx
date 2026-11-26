export function ExtraHoursHistoryCard({
  request,
  userRole,
  onOpenDecision,
  onOpenCancel,
  onWithdraw,
  withdrawing,
}) {
  if (!request) return null;

  const statusBadgeClass = {
    'Paid': 'badge-mint',
    'Deferred to Next Installment': 'badge-mint',
    'Pending Coordinator Review': 'badge-butter',
    'Awaiting Payment Choice': 'badge-butter',
    'Refunded': 'badge-cloud',
    'Cancelled': 'badge-cloud',
    'Failed': 'badge-coral',
    'Rejected': 'badge-coral',
    'Withdrawn': 'badge-cloud',
  }[request.derivedStatus] || 'badge-cloud';

  const isUndecided = !request.decision && !request.withdrawnAt;
  const isApproved = request.decision === 'approved';

  return (
    <div className="card extra-hours-card" style={{ marginBottom: '16px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid var(--line)', paddingBottom: '12px', marginBottom: '12px' }}>
        <div>
          <span className={`badge ${statusBadgeClass}`}>{request.derivedStatus}</span>
          <h4 style={{ margin: '6px 0 2px 0', fontSize: '16px' }}>
            {request.totalHours} Extra Credit Hours · {request.totalAmountEgp} EGP
          </h4>
          <span style={{ fontSize: '12px', color: 'var(--muted)' }}>
            Requested on {new Date(request.createdAt).toLocaleDateString()}
            {request.term ? ` · ${request.term.season} ${request.term.academicYear}` : ''}
          </span>
          {request.withdrawnAt && <p className="text-muted">Withdrawn on {new Date(request.withdrawnAt).toLocaleDateString()}</p>}
        </div>

        <div style={{ display: 'flex', gap: '8px' }}>
          {request.canWithdraw && onWithdraw && (
            <button type="button" className="btn-ghost btn-sm" disabled={withdrawing}
              onClick={() => onWithdraw(request)}>
              Withdraw request
            </button>
          )}
          {isUndecided && (userRole === 'coordinator' || userRole === 'admin') && (
            <button
              type="button"
              className="btn-primary btn-sm"
              onClick={() => onOpenDecision?.(request)}
            >
              Review & Decide
            </button>
          )}
          {isApproved && !request.cancelledAt && (userRole === 'coordinator' || userRole === 'admin') && (
            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={() => onOpenCancel?.(request)}
            >
              Cancel Request
            </button>
          )}
        </div>
      </div>

      <div style={{ marginBottom: '12px' }}>
        <span className="data-label" style={{ display: 'block', marginBottom: '6px' }}>Requested Courses & Cost</span>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '13px' }}>
          {(request.items ?? []).map((item) => (
            <div key={item.courseId} style={{ display: 'flex', justifyContent: 'space-between', background: 'var(--cream)', padding: '6px 10px', borderRadius: 'var(--radius-input)' }}>
              <span>
                <strong>{item.code}</strong> — {item.name} ({item.hours} hrs · <em style={{ color: item.kind === 'repeated' ? 'var(--coral)' : 'inherit' }}>{item.kind}</em>)
              </span>
              <span>
                {item.hours} × {item.unitPriceEgp} EGP = <strong>{item.subtotalEgp} EGP</strong>
              </span>
            </div>
          ))}
        </div>
      </div>

      {request.decision && (
        <div
          className={request.decision === 'approved' ? undefined : 'card-blush'}
          style={{
            padding: '10px 14px',
            borderRadius: 'var(--radius-input)',
            fontSize: '13px',
            marginTop: '10px',
            ...(request.decision === 'approved'
              ? { background: 'var(--success-bg)', border: '1px solid var(--sage-strong)' }
              : {}),
          }}
        >
          <div style={{ fontWeight: 600, marginBottom: '2px' }}>
            Coordinator Decision: <span className="text-capitalize">{request.decision}</span>
            {request.decidedAt ? ` on ${new Date(request.decidedAt).toLocaleDateString()}` : ''}
          </div>
          <div style={{ color: 'var(--ink)' }}>
            <em>"{request.decisionNote}"</em>
          </div>
        </div>
      )}

      {request.reversal && (
        <div style={{ padding: '8px 12px', background: 'var(--cream-deep)', borderRadius: 'var(--radius-input)', fontSize: '12px', marginTop: '10px' }}>
          <strong>Reversal Audit ({request.reversal.kind}):</strong> {request.reversal.amountEgp} EGP reversed by {request.reversal.performedBy} on {new Date(request.reversal.date ?? request.reversal.createdAt).toLocaleDateString()}.
          {request.reversal.reason && <span> Reason: {request.reversal.reason}</span>}
        </div>
      )}
    </div>
  );
}
