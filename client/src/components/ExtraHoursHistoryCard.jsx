import { formatExtraHoursCost, formatExtraHoursDate } from '../utils/extraHoursRequestFormat.js';
import './ExtraHoursHistoryCard.css';

// The server derives these statuses; show them in the app's sentence case with one chip colour per meaning.
const STATUS = {
  'Paid': ['Paid', 'badge-mint'],
  'Deferred to Next Installment': ['Deferred to next installment', 'badge-mint'],
  'Pending Coordinator Review': ['Awaiting Coordinator review', 'badge-waiting'],
  'Awaiting Payment Choice': ['Awaiting payment choice', 'badge-waiting'],
  'Refunded': ['Refunded', 'badge-cloud'],
  'Cancelled': ['Cancelled', 'badge-cloud'],
  'Failed': ['Payment failed', 'badge-coral'],
  'Rejected': ['Rejected', 'badge-coral'],
  'Withdrawn': ['Withdrawn', 'badge-cloud'],
};

const egp = (amountEgp) => formatExtraHoursCost(Math.round(Number(amountEgp ?? 0) * 100));
const REVERSAL_KIND = { refund: 'Refund', deferredCancellation: 'Deferred charge cancelled' };

export function ExtraHoursHistoryCard({
  request,
  userRole,
  onOpenDecision,
  onOpenCancel,
  onWithdraw,
  withdrawing,
}) {
  if (!request) return null;

  const [statusLabel, statusBadgeClass] = STATUS[request.derivedStatus] ?? [request.derivedStatus, 'badge-cloud'];
  const isStaffDecider = userRole === 'coordinator' || userRole === 'admin';
  const isUndecided = !request.decision && !request.withdrawnAt;
  const isApproved = request.decision === 'approved';

  return (
    <article className="card extra-hours-card">
      <header className="eh-card-header">
        <div className="eh-card-identity">
          <h4>{request.totalHours} extra credit hours · {egp(request.totalAmountEgp)}</h4>
          <span className={`badge ${statusBadgeClass}`}>{statusLabel}</span>
          <p className="eh-card-meta">
            Requested {formatExtraHoursDate(request.createdAt)}
            {request.term ? ` · ${request.term.season} ${request.term.academicYear}` : ''}
            {request.withdrawnAt ? ` · Withdrawn ${formatExtraHoursDate(request.withdrawnAt)}` : ''}
          </p>
        </div>

        <div className="eh-card-actions">
          {request.canWithdraw && onWithdraw && (
            <button type="button" className="btn-danger btn-sm" disabled={withdrawing} onClick={() => onWithdraw(request)}>
              {withdrawing ? 'Withdrawing…' : 'Withdraw request'}
            </button>
          )}
          {isUndecided && isStaffDecider && (
            <button type="button" className="btn-primary btn-sm" onClick={() => onOpenDecision?.(request)}>
              Review and decide
            </button>
          )}
          {isApproved && !request.cancelledAt && isStaffDecider && (
            <button type="button" className="btn-danger btn-sm" onClick={() => onOpenCancel?.(request)}>
              Cancel request
            </button>
          )}
        </div>
      </header>

      <section className="eh-card-section" aria-label="Requested courses and cost">
        <span className="data-label">Requested courses and cost</span>
        <ul className="eh-card-items">
          {(request.items ?? []).map((item) => (
            <li key={item.courseId}>
              <span>
                <strong>{item.code}</strong> {item.name} · {item.hours} hours ·{' '}
                <span className={item.kind === 'repeated' ? 'eh-kind-repeated' : 'eh-kind-new'}>
                  {item.kind === 'repeated' ? 'Repeated' : 'New'}
                </span>
              </span>
              <span>{item.hours} × {egp(item.unitPriceEgp)} = <strong>{egp(item.subtotalEgp)}</strong></span>
            </li>
          ))}
        </ul>
      </section>

      {request.decision && (
        <div className={`eh-card-note ${request.decision === 'approved' ? 'is-approved' : 'is-rejected'}`}>
          <p className="eh-card-note-title">
            Coordinator {request.decision === 'approved' ? 'approved' : 'rejected'} this request
            {request.decidedAt ? ` on ${formatExtraHoursDate(request.decidedAt)}` : ''}
          </p>
          {request.decisionNote && <p>{request.decisionNote}</p>}
        </div>
      )}

      {request.cancelledAt && <div className="eh-card-note">
        <p className="eh-card-note-title">Request cancelled on {formatExtraHoursDate(request.cancelledAt)}</p>
        {request.cancelReason && <p>{request.cancelReason}</p>}
      </div>}

      {request.reversal && (
        <div className="eh-card-note">
          <p className="eh-card-note-title">{REVERSAL_KIND[request.reversal.kind] ?? 'Reversal'}: {egp(request.reversal.amountEgp)}</p>
          <p>
            By {request.reversal.performedBy} on {formatExtraHoursDate(request.reversal.date ?? request.reversal.createdAt)}.
            {request.reversal.reason ? ` Reason: ${request.reversal.reason}` : ''}
          </p>
        </div>
      )}
    </article>
  );
}
