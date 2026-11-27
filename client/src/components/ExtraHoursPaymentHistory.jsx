import { useExtraHoursHistory } from '../hooks/useExtraHoursHistory.js';
import { IconButton } from './IconButton.jsx';
import { EmptyState } from './EmptyState.jsx';
import { LoadingState } from './LoadingState.jsx';

const statuses = {
  pending: ['Pending', 'badge-butter'],
  succeeded: ['Paid', 'badge-mint'],
  failed: ['Failed', 'badge-coral'],
  cancelled: ['Cancelled', 'badge-cloud'],
  refunded: ['Refunded', 'badge-cloud'],
  outstanding: ['Outstanding', 'badge-butter'],
};
const methods = { wallet: 'University wallet', gateway: 'Stripe sandbox' };
const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const dueDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });

export function ExtraHoursPaymentHistory({ onOpenRecord, recordRevision }) {
  const { data, error, loading, reload } = useExtraHoursHistory(recordRevision);
  if (loading) return <LoadingState label="Loading payment history…" />;
  if (error) return <section className="card">
    <p className="alert-error" role="alert">{error}</p>
    <button type="button" className="btn-ghost" onClick={reload}>Try again</button>
  </section>;
  const money = new Intl.NumberFormat(undefined, { style: 'currency', currency: data.currency });
  return <section className="card extra-hours-details" aria-label="Payment and deferred-charge history">
    <div className="extra-hours-summary">
      <h2>Payment and deferred-charge history</h2>
      <IconButton icon="refresh" label="Refresh payment history" onClick={reload} />
    </div>
    {!data.records.length ? <EmptyState title="No settlement records yet">
      Payment attempts and confirmed installment charges will appear here.
    </EmptyState> : <div className="data-table-wrap">
      <table className="data-table" aria-label="Extra-hours settlement records">
        <thead><tr>
          <th scope="col">Date</th><th scope="col">Settlement option</th><th scope="col">Details</th>
          <th scope="col" className="cell-num">Amount</th><th scope="col">Status</th>
        </tr></thead>
        <tbody>{data.records.map((record) => {
          const deferred = record.settlementOption === 'deferred';
          const [label, badge] = statuses[record.status] ?? ['Unknown', 'badge-cloud'];
          const href = `#extraHours/history/${deferred ? 'deferred' : 'payment'}/${encodeURIComponent(record.id)}`;
          return <tr key={`${record.settlementOption}:${record.id}`} className="clickable-row" onClick={(event) => {
            if (event.target.closest('a') || window.getSelection()?.type === 'Range') return;
            event.currentTarget.querySelector('a')?.click();
          }}>
            <td data-label="Date"><time dateTime={record.date}>{date.format(new Date(record.date))}</time></td>
            <td data-label="Settlement option">{deferred ? 'Deferred to next installment' : 'Pay now'}</td>
            <td data-label="Details"><a href={href} className="payment-history-link" onClick={(event) => {
              if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) onOpenRecord(event.currentTarget);
            }}>{deferred ? <>
              {record.installment.label}<br />
              <small className="text-muted">Due <time dateTime={record.installment.dueDate}>
                {dueDate.format(new Date(`${record.installment.dueDate}T00:00:00Z`))}
              </time></small>
            </> : <>{methods[record.method]}{record.attempt && <> · Attempt {record.attempt}</>}</>}</a></td>
            <td data-label="Amount" className="cell-num">{money.format(record.amount / data.minorUnitFactor)}</td>
            <td data-label="Status"><span className={`badge ${badge}`}>{label}</span></td>
          </tr>;
        })}</tbody>
      </table>
    </div>}
  </section>;
}
