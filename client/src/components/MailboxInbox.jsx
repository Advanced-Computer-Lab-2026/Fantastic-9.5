import { useState } from 'react';
import { BackLink } from './BackLink.jsx';
import { useMailbox } from '../hooks/useMailbox.js';
import { lockMailboxApi } from '../api/mailboxApi.js';
import './MailboxInbox.css';

const SENDER = 'GUC Scheduling System';

// Wraps a standalone 6-digit code in <strong> so the OTP stands out in the message.
function highlightCode(text) {
  return text.split(/\b(\d{6})\b/).map((part, index) => (index % 2 ? <strong key={index}>{part}</strong> : part));
}

// Time for today's mail, short date otherwise — like a mail client's list.
function listTime(value) {
  const date = new Date(value);
  const sameDay = date.toDateString() === new Date().toDateString();
  return sameDay
    ? date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function preview(text) {
  return text.length > 80 ? `${text.slice(0, 80)}…` : text;
}

// Unlocked mailbox for `email`, laid out like a desktop mail client: folders, message
// list, reading pane. `onLocked` returns to the security-question sign-in.
export function MailboxInbox({ email, backLabel = 'sign in', showSignOut = true, onLocked }) {
  const [selectedId, setSelectedId] = useState('');
  const { messages, loading, error, locked, refresh } = useMailbox();
  const selected = messages.find((message) => message.id === selectedId) ?? messages[0] ?? null;

  async function signOut() {
    try { await lockMailboxApi(); } finally { onLocked(); }
  }

  return (
    <div className="mailbox-page">
      <main className="mailbox-main">
        <BackLink label={backLabel} href="#home" />
        <header className="mailbox-header">
          <h1>Dev <span className="coral-text">mailbox</span></h1>
          <p>Emails and notifications for <strong>{email}</strong>. This page only exists outside production.</p>
        </header>

        <div className="mailbox-form">
          <button type="button" className="btn-primary" disabled={loading} onClick={refresh}>Refresh</button>
          {showSignOut && <button type="button" className="btn-ghost" onClick={signOut}>Sign out of mailbox</button>}
        </div>

        {locked && (
          <div className="alert-error" role="alert">
            Your mailbox session expired.{' '}
            <button type="button" className="btn-ghost" onClick={onLocked}>{showSignOut ? 'Answer your security question' : 'Reopen mailbox'}</button>
          </div>
        )}
        {error && !locked && <div className="alert-error" role="alert">{error}</div>}

        <div className="mail-client">
          <nav className="mail-folders" aria-label="Mail folders">
            <p className="mail-account" title={email}>{email}</p>
            <ul>
              <li>
                <span className="mail-folder is-active" aria-current="page">
                  <span>Inbox</span>
                  {messages.length > 0 && <span className="badge badge-butter">{messages.length}</span>}
                </span>
              </li>
            </ul>
          </nav>

          <section className="mail-list" aria-label="Inbox messages">
            <h2 className="mail-pane-title">Inbox</h2>
            {loading && <p className="mail-placeholder" role="status">Loading messages…</p>}
                        {!loading && !error && messages.length === 0 && (
              <p className="mail-placeholder">No messages yet. Notifications and OTP emails for {email} will appear here — press Refresh to check.</p>
            )}
            <ul>
              {messages.map((message) => (
                <li key={message.id}>
                  <button type="button" className={`mail-row${selected?.id === message.id ? ' is-selected' : ''}`}
                    aria-current={selected?.id === message.id ? 'true' : undefined}
                    onClick={() => setSelectedId(message.id)}>
                    <span className="mail-row-top">
                      <span className="mail-row-sender">{SENDER}</span>
                      <time dateTime={message.receivedAt}>{listTime(message.receivedAt)}</time>
                    </span>
                    <span className="mail-row-subject">{message.subject}</span>
                    <span className="mail-row-preview">{preview(message.text)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <article className="mail-reader" aria-label="Message">
            {selected ? (
              <>
                <h2>{selected.subject}</h2>
                <div className="mail-reader-head">
                  <span className="mail-avatar" aria-hidden="true">G</span>
                  <div>
                    <p className="mail-reader-from">{SENDER}</p>
                    <p className="mail-reader-to">To: {selected.to}</p>
                  </div>
                  <time dateTime={selected.receivedAt}>{new Date(selected.receivedAt).toLocaleString()}</time>
                </div>
                <p className="mail-reader-body">{highlightCode(selected.text)}</p>
              </>
            ) : (
              <p className="mail-placeholder">Select a message to read it.</p>
            )}
          </article>
        </div>
      </main>
    </div>
  );
}
