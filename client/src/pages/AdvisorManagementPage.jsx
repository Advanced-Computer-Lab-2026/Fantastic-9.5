import { BackLink } from '../components/BackLink.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { useAdvisorManagement } from '../hooks/useAdvisorManagement.js';
import './AdvisorManagementPage.css';

export function AdvisorManagementPage() {
  const { email, validEmail, advisor, loading, error, saveError, notice, saving,
    emailNotification, retryingEmail, changeEmail, refresh, changeMembership, retryEmail } = useAdvisorManagement();

  function handleMembershipChange() {
    if (advisor.isInAdvisingSystem && !window.confirm(
      `Remove ${advisor.fullName} from the advising system? Their current student assignments and previous schedule activity will be kept.`,
    )) return;
    changeMembership();
  }

  return (
    <div className="advisor-page">
      <Navbar />
      <main className="advisor-main">
        <BackLink href="#home" />
        <header className="advisor-heading">
          <h1>Manage <span className="coral-text">advisors</span></h1>
          <p>Add or remove advising membership using an existing advisor’s GUC email.</p>
        </header>

        <section className="card advisor-management" aria-label="Advisor lookup and membership" aria-busy={loading || saving}>
          <label className="form-label" id="advisor-email-label" htmlFor="advisor-email">Advisor’s GUC email</label>
          <input id="advisor-email" className="form-input advisor-email" type="email" inputMode="email"
            autoComplete="off" autoCapitalize="none" spellCheck={false}
            placeholder="e.g. amr.talaat@guc.edu.eg" value={email} disabled={saving}
            aria-describedby="advisor-email-hint"
            onChange={(event) => changeEmail(event.target.value)} />
          <p id="advisor-email-hint" className="advisor-hint">
            Use a staff email ending in @guc.edu.eg. The advisor’s name will appear automatically.
          </p>

          {loading && <p className="advisor-empty" role="status">Looking up advisor…</p>}
          {!loading && !error && !saveError && !advisor && <p className="advisor-empty">
            {email.trim() && !validEmail
              ? 'Enter a complete GUC staff email to find the advisor.'
              : 'Enter an advisor’s email above to view their name and advising membership.'}
          </p>}
          {(error || saveError) && <div className="advisor-feedback" role="alert">
            <p>{error || saveError}</p>
            <button type="button" className="btn-ghost" onClick={refresh} disabled={loading || saving}>Look up again</button>
          </div>}
          {notice && <p className="advisor-notice" role="status">{notice}</p>}
          {emailNotification?.status === 'sent' && <p className="advisor-hint" role="status">Email notification sent to {advisor.email}.</p>}
          {emailNotification?.status === 'failed' && <div className="advisor-feedback" role="alert">
            <p>{emailNotification.message}</p>
            <button type="button" className="btn-ghost" onClick={retryEmail} disabled={saving || loading}>
              {retryingEmail ? 'Sending email…' : 'Retry email'}
            </button>
          </div>}

          {advisor && <section className="advisor-result" aria-labelledby="advisor-name">
            <h2 id="advisor-name">{advisor.fullName}</h2>
            <dl className="advisor-fields">
              <div>
                <dt className="form-label">GUC email</dt>
                <dd>{advisor.email}</dd>
              </div>
              <div>
                <dt className="form-label">Account status</dt>
                <dd><span className={`badge ${advisor.isActive ? 'badge-mint' : 'badge-cloud'}`}>
                  {advisor.isActive ? 'Active account' : 'Deactivated account'}
                </span></dd>
              </div>
              <div>
                <dt className="form-label">Advising membership</dt>
                <dd><span className={`badge ${advisor.isInAdvisingSystem ? 'badge-mint' : 'badge-cloud'}`}>
                  {advisor.isInAdvisingSystem ? 'In advising system' : 'Not in advising system'}
                </span></dd>
              </div>
            </dl>
            <p className="advisor-explanation">
              {advisor.isInAdvisingSystem
                ? 'Current student assignments and previous schedule activity are kept.'
                : advisor.isActive
                  ? 'Add this advisor to the advising system. Student assignments are managed separately.'
                  : 'Ask an administrator to activate this account before adding the advisor.'}
            </p>
            <div className="advisor-actions">
              <button type="button" className={advisor.isInAdvisingSystem ? 'btn-ghost' : 'btn-primary'}
                disabled={saving || loading || (!advisor.isInAdvisingSystem && !advisor.isActive)} onClick={handleMembershipChange}>
                {saving && !retryingEmail ? (advisor.isInAdvisingSystem ? 'Removing advisor…' : 'Adding advisor…')
                  : advisor.isInAdvisingSystem ? 'Remove advisor' : 'Add advisor'}
              </button>
              <button type="button" className="btn-ghost" onClick={refresh} disabled={saving || loading}>Look up again</button>
            </div>
          </section>}
        </section>
      </main>
    </div>
  );
}
