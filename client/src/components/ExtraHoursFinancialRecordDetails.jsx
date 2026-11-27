import { Icon } from './Icon.jsx';
import { LoadingState } from './LoadingState.jsx';
import { capitalize } from '../utils/scheduleFormat.js';
import './ExtraHoursFinancialRecordDetails.css';
import { formatExtraHoursCost } from '../utils/extraHoursRequestFormat.js';

// Mint for a settled amount, butter for an open one, cloud for a closed one, coral for a failure.
const STATUS_BADGE = {
  succeeded: 'badge-mint',
  outstanding: 'badge-butter',
  pending: 'badge-butter',
  refunded: 'badge-cloud',
  cancelled: 'badge-cloud',
  failed: 'badge-coral',
};
const SETTLEMENT_LABELS = { wallet: 'Wallet', gateway: 'Payment gateway', deferred: 'Next installment' };
const WALLET_TYPES = { paymentDebit: 'Payment debit', refundCredit: 'Refund credit' };

function statusBadge(status) {
  return <span className={`badge ${STATUS_BADGE[status?.toLowerCase()] ?? 'badge-cloud'}`}>{status}</span>;
}

const money = formatExtraHoursCost;
const dateLabel = (value) => (value ? new Date(value).toLocaleDateString() : '—');
const dateTimeLabel = (value) => (value ? new Date(value).toLocaleString() : '—');

// A staff member as their name, with their email under it.
function Staff({ staff }) {
  if (!staff) return 'Not recorded';
  return <>{staff.fullName}{staff.email && <small className="finance-fact-sub">{staff.email}</small>}</>;
}

function Fact({ label, children, wide = false }) {
  return <div className={`finance-fact${wide ? ' finance-fact-wide' : ''}`}>
    <dt>{label}</dt>
    <dd>{children}</dd>
  </div>;
}

function Panel({ title, icon, children }) {
  return <section className="finance-panel">
    <h3 className="finance-panel-title"><Icon name={icon} size={16} />{title}</h3>
    <dl className="finance-facts">{children}</dl>
  </section>;
}

// #101 The complete details of one extra-hours financial record. The header answers "what, how much,
// for whom and in what state"; a reversal is called out under it; the rest is grouped into panels.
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

  const { request, payment, deferred, reversal } = detail;
  const isPayment = detail.type === 'payment';
  const term = detail.term ? `${capitalize(detail.term.season)} ${detail.term.academicYear}` : null;
  const settlement = SETTLEMENT_LABELS[detail.settlementOption] ?? capitalize(detail.settlementOption ?? '—');
  const canRefund = detail.canRefund && onRefund;
  const canCancel = detail.canCancel && onCancelCharge;
  const wallet = payment?.walletTransaction;

  return <section className="card finance-detail" aria-labelledby="finance-record-title">
    <header className="finance-detail-header">
      <div className="finance-detail-identity">
        <span className="record-eyebrow">{isPayment ? 'Payment' : 'Deferred charge'}</span>
        <div className="finance-detail-heading">
          <h2 id="finance-record-title" className="record-title">{detail.reference ?? (isPayment ? 'Payment record' : 'Deferred charge')}</h2>
          {statusBadge(detail.status)}
        </div>
        <p className="finance-detail-summary">
          {[`${detail.student.fullName} (${detail.student.studentId})`, term, settlement, dateLabel(detail.date)].filter(Boolean).join(' · ')}
        </p>
      </div>
      <div className="finance-detail-amount">
        <span>Amount</span>
        <strong>{money(detail.amount)}</strong>
      </div>
    </header>

    {(canRefund || canCancel) && <div className="finance-detail-actions">
      {canRefund && <button type="button" className="btn-danger" onClick={onRefund}>Refund to wallet</button>}
      {canCancel && <button type="button" className="btn-danger" onClick={onCancelCharge}>Cancel deferred charge</button>}
    </div>}

    {reversal && <div className="finance-reversal" role="note">
      <Icon name="undo" size={18} />
      <div>
        <p className="finance-reversal-title">
          {capitalize(reversal.kind)} of {money(reversal.amount)} on {dateTimeLabel(reversal.date)}
        </p>
        <p>By {reversal.performedBy?.fullName ?? 'Not recorded'}{reversal.reason && <> · {reversal.reason}</>}</p>
      </div>
    </div>}

    <div className="finance-panels">
      {/* Student and the payment / charge stack on the left; the request sits beside them. */}
      <div className="finance-panel-stack">
      <Panel title="Student" icon="user">
        <Fact label="Name">{detail.student.fullName}</Fact>
        <Fact label="Student ID">{detail.student.studentId}</Fact>
        <Fact label="GUC email" wide>{detail.student.email || '—'}</Fact>
        <Fact label="Term">{term ?? '—'}</Fact>
      </Panel>

      {payment && <Panel title="Payment" icon="send">
        <Fact label="Method">{SETTLEMENT_LABELS[payment.method] ?? capitalize(payment.method)}</Fact>
        <Fact label="Attempt">{payment.attempt}</Fact>
        <Fact label="Completed at">{dateTimeLabel(payment.completedAt)}</Fact>
        <Fact label="Transaction reference" wide><span className="finance-mono">{payment.reference ?? '—'}</span></Fact>
        {wallet && <Fact label="Wallet transaction" wide>
          {WALLET_TYPES[wallet.type] ?? wallet.type} of {money(wallet.amount)}
          <small className="finance-fact-sub">Balance after: {money(wallet.balanceAfter)}</small>
        </Fact>}
      </Panel>}

      {deferred && <Panel title="Deferred charge" icon="calendar">
        <Fact label="Installment" wide>{deferred.installment.label ?? '—'}</Fact>
        <Fact label="Due date">{dateLabel(deferred.installment.dueDate)}</Fact>
        <Fact label="Confirmed at">{dateTimeLabel(deferred.confirmedAt)}</Fact>
        {deferred.cancelledAt && <Fact label="Cancelled at">{dateTimeLabel(deferred.cancelledAt)}</Fact>}
      </Panel>}
      </div>

      {request && <Panel title="Request and decision" icon="flag">
        <Fact label="Decision">{request.decision
          ? <span className={`badge ${request.decision === 'approved' ? 'badge-mint' : 'badge-coral'}`}>{capitalize(request.decision)}</span>
          : <span className="badge badge-waiting">Not decided</span>}</Fact>
        <Fact label="Decided at">{dateTimeLabel(request.decidedAt)}</Fact>
        <Fact label="Requested by"><Staff staff={request.requestedBy} /></Fact>
        <Fact label="Decided by"><Staff staff={request.decidedBy} /></Fact>
        {request.decisionNote && <Fact label="Response note" wide>{request.decisionNote}</Fact>}
        {/* A reversal is the same event, already called out above the panels. */}
        {request.cancelledAt && !reversal && <>
          <Fact label="Request cancelled at">{dateTimeLabel(request.cancelledAt)}</Fact>
          <Fact label="Request cancelled by"><Staff staff={request.cancelledBy} /></Fact>
          {request.cancelReason && <Fact label="Cancellation reason" wide>{request.cancelReason}</Fact>}
        </>}
        <Fact label="Request reference" wide><span className="finance-mono">{request.id}</span></Fact>
      </Panel>}
    </div>

    {request && <section className="finance-breakdown" aria-labelledby="finance-breakdown-title">
      <h3 id="finance-breakdown-title" className="finance-panel-title"><Icon name="book" size={16} />Course breakdown</h3>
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
              <td data-label="Course"><strong>{item.code}</strong> <small>{item.name}</small></td>
              <td data-label="Kind">{capitalize(item.kind)}</td>
              <td data-label="Hours" className="cell-num">{item.hours}</td>
              <td data-label="Price / hour" className="cell-num">{money(item.unitPrice)}</td>
              <td data-label="Subtotal" className="cell-num">{money(item.subtotal)}</td>
            </tr>)}
          </tbody>
          <tfoot>
            <tr className="finance-breakdown-total">
              <th scope="row" colSpan={2}>Total</th>
              <td data-label="Hours" className="cell-num">{request.totalHours}</td>
              <td aria-hidden="true" />
              <td data-label="Total" className="cell-num">{money(request.totalAmount)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>}

    {children}
  </section>;
}
