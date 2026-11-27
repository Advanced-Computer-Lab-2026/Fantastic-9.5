import { LoadingState } from './LoadingState.jsx';
import { capitalize } from '../utils/scheduleFormat.js';
import './ExtraHoursFinancialRecordDetails.css';
import { formatExtraHoursCost } from '../utils/extraHoursRequestFormat.js';

// Only the badge classes that exist in index.css are used: mint for a settled
// amount, butter for an open amount, cloud for a closed one, coral for a failure.
const STATUS_BADGE = {
  succeeded: 'badge-mint',
  outstanding: 'badge-butter',
  pending: 'badge-butter',
  refunded: 'badge-cloud',
  cancelled: 'badge-cloud',
  failed: 'badge-coral',
};

function statusBadge(status) {
  return <span className={`badge ${STATUS_BADGE[status?.toLowerCase()] ?? 'badge-cloud'}`}>{status}</span>;
}

const money = formatExtraHoursCost;

function dateLabel(value) {
  return value ? new Date(value).toLocaleDateString() : '—';
}

function dateTimeLabel(value) {
  return value ? new Date(value).toLocaleString() : '—';
}

function staffLabel(staff) {
  if (!staff) return 'Not recorded';
  return `${staff.fullName}${staff.email ? ` · ${staff.email}` : ''}`;
}

function Fact({ label, children }) {
  return <div className="finance-fact">
    <dt className="data-label">{label}</dt>
    <dd>{children}</dd>
  </div>;
}

// #101 The complete details of one extra-hours financial record: the student, the
// request behind it, the payment or deferred charge and the reversal audit.
export function ExtraHoursFinancialRecordDetails({
  detail, loading, error, onRetry, onRefund, onCancelCharge, children,
}) {
  if (loading) return <section className="card finance-detail" aria-label="Financial record details">
    <LoadingState label="Loading the record details…" rows={4} />
  </section>;

  if (error) return <section className="card finance-detail" aria-label="Financial record details">
    <p className="alert-error" role="alert">{error}</p>
    <div className="finance-detail-actions">
      <button type="button" className="btn-ghost" onClick={onRetry}>Try again</button>
    </div>
  </section>;

  if (!detail) return null;

  const request = detail.request;

  return <section className="card finance-detail" aria-label="Financial record details">
    <div className="template-section-heading">
      <div>
        <span className="record-eyebrow">{detail.type === 'payment' ? 'Payment' : 'Deferred charge'}</span>
        <div className="finance-detail-heading">
          <h2 className="record-title">{detail.reference ?? (detail.type === 'payment' ? 'Payment record' : 'Deferred charge')}</h2>
          {statusBadge(detail.status)}
        </div>
      </div>
    </div>

    <h3>Settlement summary</h3>
    <dl className="finance-facts">
      <Fact label="Student">{detail.student.fullName} · {detail.student.studentId}</Fact>
      <Fact label="Student email">{detail.student.email || '—'}</Fact>
      <Fact label="Term">{detail.term ? `${capitalize(detail.term.season)} ${detail.term.academicYear}` : '—'}</Fact>
      <Fact label="Date">{dateLabel(detail.date)}</Fact>
      <Fact label="Amount">{money(detail.amount)}</Fact>
      <Fact label="Settlement">{capitalize(detail.settlementOption ?? '—')}</Fact>
      {detail.payment && <Fact label="Payment attempt">Attempt {detail.payment.attempt} · {capitalize(detail.payment.method)}</Fact>}
    </dl>

    {request && <>
      <h3>Request and decision history</h3>
      <dl className="finance-facts">
        <Fact label="Request reference">{request.id}</Fact>
        <Fact label="Requested by">{staffLabel(request.requestedBy)}</Fact>
        <Fact label="Decision">{request.decision ? capitalize(request.decision) : 'Not decided'}</Fact>
        <Fact label="Decided by">{staffLabel(request.decidedBy)}</Fact>
        <Fact label="Decided at">{dateTimeLabel(request.decidedAt)}</Fact>
        <Fact label="Total hours">{request.totalHours}</Fact>
        <Fact label="Total amount">{money(request.totalAmount)}</Fact>
      </dl>
      {request.cancelledAt && <dl className="finance-facts">
        <Fact label="Request cancelled at">{dateTimeLabel(request.cancelledAt)}</Fact>
        <Fact label="Request cancelled by">{staffLabel(request.cancelledBy)}</Fact>
        {request.cancelReason && <Fact label="Cancellation reason">{request.cancelReason}</Fact>}
      </dl>}
      {request.decisionNote && <p className="finance-note"><strong>Response note:</strong> {request.decisionNote}</p>}

      <h3>Course breakdown</h3>
      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Course</th>
              <th>Kind</th>
              <th className="cell-num">Hours</th>
              <th className="cell-num">Price / hour</th>
              <th className="cell-num">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {request.items.map((item) => <tr key={item.courseId}>
              <td data-label="Course">
                <strong>{item.code}</strong> <small>{item.name}</small>
              </td>
              <td data-label="Kind">{capitalize(item.kind)}</td>
              <td data-label="Hours" className="cell-num">{item.hours}</td>
              <td data-label="Price / hour" className="cell-num">{money(item.unitPrice)}</td>
              <td data-label="Subtotal" className="cell-num">{money(item.subtotal)}</td>
            </tr>)}
          </tbody>
        </table>
      </div>
    </>}

    {detail.payment && <>
      <h3>Payment</h3>
      <dl className="finance-facts">
        <Fact label="Method">{capitalize(detail.payment.method)}</Fact>
        <Fact label="Attempt">{detail.payment.attempt}</Fact>
        <Fact label="Status">{detail.payment.status}</Fact>
        <Fact label="Transaction reference">{detail.payment.reference ?? '—'}</Fact>
        <Fact label="Completed at">{dateTimeLabel(detail.payment.completedAt)}</Fact>
        <Fact label="Wallet transaction">{detail.payment.walletTransaction
          ? `${detail.payment.walletTransaction.type} · ${money(detail.payment.walletTransaction.amount)} · balance after ${money(detail.payment.walletTransaction.balanceAfter)}`
          : 'Not a wallet payment'}</Fact>
      </dl>
    </>}

    {detail.deferred && <>
      <h3>Deferred charge</h3>
      <dl className="finance-facts">
        <Fact label="Installment">{detail.deferred.installment.label ?? '—'}</Fact>
        <Fact label="Due date">{dateLabel(detail.deferred.installment.dueDate)}</Fact>
        <Fact label="Confirmed at">{dateTimeLabel(detail.deferred.confirmedAt)}</Fact>
        <Fact label="Cancelled at">{detail.deferred.cancelledAt ? dateTimeLabel(detail.deferred.cancelledAt) : 'Not cancelled'}</Fact>
      </dl>
    </>}

    {detail.reversal && <>
      <h3>Reversal</h3>
      <dl className="finance-facts">
        <Fact label="Kind">{capitalize(detail.reversal.kind)}</Fact>
        <Fact label="Amount">{money(detail.reversal.amount)}</Fact>
        <Fact label="Performed by">{staffLabel(detail.reversal.performedBy)}</Fact>
        <Fact label="Date">{dateTimeLabel(detail.reversal.date)}</Fact>
      </dl>
      {detail.reversal.reason && <p className="finance-note"><strong>Reason:</strong> {detail.reversal.reason}</p>}
    </>}

    {children}
    {((detail.canRefund && onRefund) || (detail.canCancel && onCancelCharge)) && <div className="finance-detail-actions">
      {detail.canRefund && onRefund && <button type="button" className="btn-danger" onClick={onRefund}>
        Refund to wallet</button>}
      {detail.canCancel && onCancelCharge && <button type="button" className="btn-danger" onClick={onCancelCharge}>
        Cancel deferred charge</button>}
    </div>}
  </section>;
}
