import { useState } from 'react';
import { BackLink } from '../components/BackLink.jsx';
import { useMailboxAccess } from '../hooks/useMailboxAccess.js';
import './MailboxLoginPage.css';

// Sign-in for the dev mailbox: no password — the address is unlocked by answering a
// random security question (development only: any answer is accepted).
export function MailboxLoginPage({ initialEmail = '', notice = '', backLabel = 'sign in', onUnlocked }) {
  const { step, email, question, loading, error, checkEmail, unlock, changeEmail } =
    useMailboxAccess(initialEmail, onUnlocked);
  const [draftEmail, setDraftEmail] = useState(initialEmail);
  const [answer, setAnswer] = useState('');

  function submit(event) {
    event.preventDefault();
    if (step === 'email') checkEmail(draftEmail);
    else unlock(answer);
  }

  function back() {
    setAnswer('');
    changeEmail();
  }

  const titles = {
    email: 'Sign in to your mailbox',
    answer: 'Answer your security question',
  };

  return (
    <div className="mailbox-login-page">
      <main className="mailbox-login-main">
        <BackLink label={backLabel} href="#home" />
        <form className="card mailbox-login-card" onSubmit={submit}>
          <span className="mailbox-login-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor"
              strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <path d="m3 7 9 6 9-6" />
            </svg>
          </span>
          <h1>{titles[step]}</h1>
          {step !== 'email' && <p className="mailbox-login-account">{email}</p>}

          {notice && step === 'email' && <div className="alert-error" role="alert">{notice}</div>}
          {error && <div className="alert-error" role="alert">{error}</div>}

          {step === 'email' && (
            <label className="mailbox-login-field">
              <span className="form-label">GUC email address</span>
              <input type="email" className="form-input" required autoFocus value={draftEmail}
                placeholder="name@student.guc.edu.eg" onChange={(e) => setDraftEmail(e.target.value)} />
            </label>
          )}

          {step === 'answer' && question && (
            <label className="mailbox-login-field">
              <span className="form-label">{question.text}</span>
              <input type="text" className="form-input" required autoFocus autoComplete="off" value={answer}
                onChange={(e) => setAnswer(e.target.value)} />
            </label>
          )}

          <div className="mailbox-login-actions">
            {step !== 'email' && (
              <button type="button" className="btn-ghost" disabled={loading} onClick={back}>Use another address</button>
            )}
            <button type="submit" className="btn-primary" disabled={loading}>
              {loading ? 'Please wait…' : step === 'email' ? 'Next' : 'Open mailbox'}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
