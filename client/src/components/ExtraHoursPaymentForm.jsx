import { useState } from 'react';
import { IconButton } from './IconButton.jsx';
import { useConfirm } from '../hooks/useConfirm.js';
import { useExtraHoursPayment } from '../hooks/useExtraHoursPayment.js';
import { ConfirmDialog } from './ConfirmDialog.jsx';
import { LoadingState } from './LoadingState.jsx';
import { ExtraHoursDocument } from './ExtraHoursDocument.jsx';

export function ExtraHoursPaymentForm({ request, money }) {
  const [method, setMethod] = useState('');
  const [showOptions, setShowOptions] = useState(false);
  const [showReceipt, setShowReceipt] = useState(false);
  const { confirm, dialogProps } = useConfirm();
  const { details, loading, busy, error, reload, submit, retry, cancel } = useExtraHoursPayment(request._id);
  const amount = money(details?.amount ?? request.totalAmount);
  const stale = (details?.canStart && details.version !== request.version)
    || ((details?.canStart || details?.canRetry) && details.amount !== request.totalAmount);
  const walletReady = details?.balance >= details?.amount;
  const methodReady = method === 'wallet' ? walletReady : method === 'gateway' && details?.gatewayAvailable;
  async function pay(event) {
    event.preventDefault();
    if (!methodReady || busy) return;
    if (method === 'wallet' && !await confirm({
      title: `Pay ${amount} from your wallet?`,
      message: 'The full amount will be deducted from your wallet and the approved courses added to your draft.',
      confirmLabel: 'Pay from wallet', cancelLabel: 'Keep reviewing',
    })) return;
    await submit(method);
  }
  async function cancelCheckout() {
    if (busy || !details?.canCancel) return;
    if (await confirm({
      title: 'Cancel this sandbox checkout?',
      message: 'This closes the current checkout. Once Stripe confirms it is closed, you can start a fresh attempt.',
      confirmLabel: 'Cancel checkout', cancelLabel: 'Keep checkout open',
    })) await cancel();
  }

  if (loading) return <LoadingState label="Loading payment options…" />;
  return <section className="extra-hours-choice-result" aria-label="Payment">
    <h3>{details?.activated ? 'Payment' : 'Pay now'}</h3>
    {error && <div className="alert-error" role="alert">
      <p>{error}</p><IconButton icon="refresh" label="Reload payment options" disabled={busy} onClick={reload} />
    </div>}
    {details?.activated && <p className="alert-success" role="status">
      Payment complete{details.payment?.method === 'wallet' ? ' from your wallet' : ' through the sandbox gateway'}.
      Your extra hours are active and the approved courses are in your draft. Your Advisor can now assign class groups.
    </p>}
    {!details?.activated && details?.payment?.status === 'succeeded' && <p role="status">
      Payment received. {details.activationIssue ?? 'The extra hours have not been activated. Contact your Advisor if this persists.'}
    </p>}
    {details?.payment?.status === 'pending' && <p role="status">
      Sandbox checkout is pending. {details.canResume
        ? 'Continue in Stripe, or cancel this checkout to start a fresh attempt.'
        : 'Check the status if you already completed it.'}
    </p>}
    {['cancelled', 'failed'].includes(details?.payment?.status) && <p role="status">
      Sandbox checkout {details.payment.status}. No extra hours were activated.
    </p>}
    {details && !details.payment && !details.canStart && !details.activated && <p>This request is no longer available for payment.</p>}
    {(details?.canResume || details?.canCheck || details?.canCancel || (details?.canRetry && !stale)) && <div className="form-actions">
      {details.canResume && <button className="btn-primary" type="button" disabled={busy} onClick={() => submit('gateway')}>Continue to Stripe sandbox</button>}
      {details.canRetry && !stale && <button className="btn-primary" type="button" disabled={busy} onClick={retry}>Retry {amount} in Stripe sandbox</button>}
      {details.canCheck && <button className="btn-ghost" type="button" disabled={busy} onClick={() => submit()}>Check payment status</button>}
      {details.canCancel && <button className="btn-ghost" type="button" disabled={busy} onClick={cancelCheckout}>Cancel sandbox checkout</button>}
    </div>}
    {stale && <p role="status">The approved request changed. Use Reload requests to review its latest courses and cost.</p>}
    {details?.canStart && !stale && !showOptions && <div className="form-actions">
      <button className="btn-primary" type="button" onClick={() => setShowOptions(true)}>Pay now · {amount}</button>
    </div>}
    {details?.canStart && !stale && showOptions && <>
      <form onSubmit={pay}>
        <fieldset className="form-section" disabled={busy}>
          <legend>Choose how to pay {amount}</legend>
          <div className="extra-hours-choices">
            <label className="extra-hours-choice" aria-disabled={!walletReady}
              style={!walletReady ? { opacity: 0.5, filter: 'grayscale(1)', cursor: 'not-allowed' } : undefined}>
              <input type="radio" name="payment-method" value="wallet" checked={method === 'wallet'} disabled={!walletReady}
                onChange={() => setMethod('wallet')} required />
              <span><strong>My wallet</strong><span>Available balance: {money(details.balance)}.
                {!walletReady && ' Insufficient balance: the full amount is required.'}</span></span>
            </label>
            <label className="extra-hours-choice" aria-disabled={!details.gatewayAvailable}
              style={!details.gatewayAvailable ? { opacity: 0.5, filter: 'grayscale(1)', cursor: 'not-allowed' } : undefined}>
              <input type="radio" name="payment-method" value="gateway" checked={method === 'gateway'} disabled={!details.gatewayAvailable}
                onChange={() => setMethod('gateway')} required />
              <span><strong>Stripe sandbox</strong><span>{details.gatewayAvailable
                ? 'Continue to Stripe to pay with test card details. No real money is charged.'
                : 'Sandbox checkout is not available right now.'}</span></span>
            </label>
          </div>
        </fieldset>
        <div className="form-actions"><button className="btn-primary" type="submit" disabled={!methodReady || busy}>
          {method === 'gateway' ? 'Continue to Stripe sandbox' : 'Review wallet payment'}
        </button>
        <button className="btn-ghost" type="button" disabled={busy} onClick={() => { setShowOptions(false); setMethod(''); }}>Close</button></div>
      </form>
    </>}
    {details?.payment?.status === 'succeeded' && <>
      <div className="form-actions"><button className="btn-ghost" type="button" aria-expanded={showReceipt}
        onClick={() => setShowReceipt((value) => !value)}>{showReceipt ? 'Hide receipt' : 'View payment receipt'}</button></div>
      {showReceipt && <ExtraHoursDocument requestId={request._id} />}
    </>}
    <ConfirmDialog {...dialogProps} />
    {busy && <p role="status">Checking payment…</p>}
  </section>;
}
