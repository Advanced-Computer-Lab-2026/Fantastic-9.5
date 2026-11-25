import { useConfirm } from '../hooks/useConfirm.js';
import { IconButton } from './IconButton.jsx';
import { useExtraHoursInstallment } from '../hooks/useExtraHoursInstallment.js';
import { ConfirmDialog } from './ConfirmDialog.jsx';
import { LoadingState } from './LoadingState.jsx';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'long', timeZone: 'UTC' });
const dateLabel = (date) => dateFormat.format(new Date(`${date}T00:00:00Z`));

export function ExtraHoursInstallmentForm({ request, money }) {
  const { details, loading, saving, error, reload, submit } = useExtraHoursInstallment(request._id);
  const { confirm, dialogProps } = useConfirm();
  const stale = details?.canReview && (details.version !== request.version || details.amount !== request.totalAmount);

  async function review() {
    if (!details?.installment || saving || stale || error) return;
    const amount = money(details.amount);
    const due = dateLabel(details.installment.dueDate);
    if (await confirm({
      title: 'Confirm installment charge?',
      message: `${amount} will be added to your next university installment, due ${due}. Your extra hours and approved courses will become active in your draft immediately. Nothing is charged to your wallet or a card now.`,
      confirmLabel: 'Confirm installment charge', cancelLabel: 'Keep reviewing',
    })) await submit();
  }

  if (loading) return <LoadingState label="Loading installment details…" />;
  return <section className="extra-hours-choice-result" aria-label="Next university installment">
    <h3>Next university installment</h3>
    {error && <div className="alert-error" role="alert">
      <p>{error}</p><IconButton icon="refresh" label="Reload installment details" disabled={saving} onClick={reload} />
    </div>}
    {details?.charge?.status === 'outstanding' && <>
      {details.activated
        ? <p className="alert-success" role="status">Deferred to next installment. Your extra hours are active and the approved courses are in your draft.</p>
        : <p role="status">The installment charge is outstanding. The extra hours are not active.</p>}
      <a href={`#extraHours/history/deferred/${details.charge.id}`} className="payment-history-link">Open deferred charge details</a>
    </>}
    {details?.charge?.status === 'cancelled' && <p role="status">This installment charge was cancelled.{' '}
      <a href={`#extraHours/history/deferred/${details.charge.id}`} className="payment-history-link">Open deferred charge details</a></p>}
    {details && !details.charge && !details.canReview && <p>This request is no longer available for installment confirmation.</p>}
    {stale && <p role="status">The approved request changed. Use Reload requests to review its latest courses and cost.</p>}
    {details?.canReview && !stale && (details.installment ? <>
      <p><strong>{money(details.amount)}</strong> will be added to the installment due <time dateTime={details.installment.dueDate}>
        {dateLabel(details.installment.dueDate)}</time>. Your wallet balance will stay the same.</p>
      <div className="form-actions"><button type="button" className="btn-primary" disabled={saving || Boolean(error)} onClick={review}>
        {saving ? 'Confirming installment…' : 'Review installment charge'}
      </button></div>
    </> : <p role="status">The next installment date is not available. Contact the university before confirming.</p>)}
    <ConfirmDialog {...dialogProps} />
  </section>;
}
