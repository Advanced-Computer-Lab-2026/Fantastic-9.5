import { LoadingState } from '../components/LoadingState.jsx';
import { BackLink } from '../components/BackLink.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { useWallet } from '../hooks/useWallet.js';
import './WalletPage.css';

function dateLabel(value) {
  return new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function relatedLabel(kind) {
  const words = kind.replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/[_-]/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function WalletPage({ onBack }) {
  const { data, loading, error, loadingMore, moreError, notice, refresh, loadOlder } = useWallet();
  const money = (amount) => new Intl.NumberFormat(undefined, { style: 'currency', currency: data.currency })
    .format(amount / data.minorUnitFactor);
  return <div className="page wallet-page"><Navbar /><main className="page-main wallet-main">
    <BackLink onClick={onBack} />
    <PageHeader badge={<span className="badge badge-butter">Advising student</span>}
      title={<>Your <span className="coral-text">wallet</span></>} subtitle="View your balance, refund credits and payment debits."
      actions={<button type="button" className="btn-ghost" disabled={loading || loadingMore} onClick={refresh}>Refresh wallet</button>} />
    {loading && <LoadingState label="Loading your wallet…" />}
    {error && <section className="card"><p className="alert-error" role="alert">{error}</p>
      <button type="button" className="btn-ghost" onClick={refresh}>Try again</button></section>}
    {!loading && !error && data && <>
      {notice && <p className="wallet-muted" role="status">{notice}</p>}
      {!data.wallet ? <section className="card wallet-unavailable"><h2>Wallet not set up yet</h2>
        <p className="wallet-muted">Your wallet is not available yet. Contact an Administrator if you expect a balance or transaction history.</p></section> : <>
        <section className="card wallet-balance" aria-label="Current wallet balance"><span className="form-label">Current balance</span>
          <p className="wallet-balance-value">{money(data.wallet.balance)}</p>
          <p className="wallet-muted">{data.wallet.updatedAt ? `Last balance update: ${dateLabel(data.wallet.updatedAt)} (your local time).` : 'Current stored balance.'}</p>
          <span className="badge badge-cloud">Read only</span>
        </section>
        <section className="card wallet-history" aria-label="Wallet transaction history">
          <h2>Transaction history</h2><p className="wallet-muted">Newest first · All amounts in {data.currency} · Dates in your local time.</p>
          {!data.transactions.length ? <p className="wallet-empty">No wallet transactions yet.</p> : <ol className="wallet-transactions">
            {data.transactions.map((transaction) => {
              const credit = transaction.type === 'refundCredit';
              return <li className="wallet-transaction" key={transaction._id}>
                <div className="wallet-transaction-heading"><span className={`badge ${credit ? 'badge-mint' : 'badge-cloud'}`}>{credit ? 'Refund credit' : 'Payment debit'}</span>
                  <strong className="wallet-amount">{credit ? '+' : '−'}{money(transaction.amount)}</strong></div>
                <dl className="wallet-transaction-details">
                  <div><dt>Date</dt><dd><time dateTime={transaction.createdAt}>{dateLabel(transaction.createdAt)}</time></dd></div>
                  <div><dt>Resulting balance</dt><dd className="wallet-amount">{money(transaction.balanceAfter)}</dd></div>
                  <div className="wallet-related"><dt>Related request or payment</dt><dd>{transaction.related ? <>
                    <span>{relatedLabel(transaction.related.kind)}</span><span className="wallet-reference">Reference: {transaction.related.item}</span>
                  </> : 'No related request or payment recorded'}</dd></div>
                </dl>
              </li>;
            })}
          </ol>}
          {moreError && <p className="alert-error" role="alert">{moreError}</p>}
          {data.nextCursor && <div className="wallet-history-actions"><button type="button" className="btn-ghost" disabled={loadingMore} onClick={loadOlder}>
            {loadingMore ? 'Loading older transactions…' : moreError ? 'Retry older transactions' : 'Load older transactions'}</button></div>}
          {!!data.transactions.length && !data.nextCursor && <p className="wallet-history-end">You’ve reached the beginning of your transaction history.</p>}
        </section>
      </>}
    </>}
  </main></div>;
}
