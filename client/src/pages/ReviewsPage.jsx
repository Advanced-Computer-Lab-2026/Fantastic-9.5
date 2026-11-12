import { useState } from 'react';
import { BackLink } from '../components/BackLink.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { useReviews } from '../hooks/useReviews.js';

function DecisionForm({ approveLabel, rejectLabel, onDecide }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (decision) => {
    if (!note.trim()) { setError('A response note is required.'); return; }
    setBusy(true); setError('');
    try { await onDecide(decision, note.trim()); }
    catch (failure) { setError(failure.message); setBusy(false); }
  };
  return (
    <div>
      <label className="field-label">Response note
        <textarea className="input" rows={2} maxLength={1000} value={note} disabled={busy}
          onChange={(event) => setNote(event.target.value)} />
      </label>
      {error && <p className="alert-error" role="alert">{error}</p>}
      <div style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 'var(--space-2)' }}>
        <button type="button" className="btn-primary btn-sm" disabled={busy} onClick={() => submit(approveLabel.value)}>{approveLabel.label}</button>
        <button type="button" className="btn-ghost btn-sm" disabled={busy} onClick={() => submit(rejectLabel.value)}>{rejectLabel.label}</button>
      </div>
    </div>
  );
}

// #109 / #113: the Coordinator decides pending exit-exam requests and graduation plans here.
export function ReviewsPage({ onBack }) {
  const { exams, plans, loading, error, reload, decideExam, decidePlan } = useReviews();
  return (
    <div className="page">
      <Navbar />
      <main className="page-main">
        <BackLink label="dashboard" onClick={onBack} />
        <PageHeader badge={<span className="badge badge-mint">Coordinator</span>}
          title={<>Pending <span className="coral-text">reviews</span></>}
          subtitle="Exit-exam requests and graduation plans submitted by Advisors." />
        {loading && <LoadingState label="Loading reviews…" />}
        {error && (
          <div className="card student-detail-state">
            <p className="alert-error" role="alert">{error}</p>
            <button type="button" className="btn-primary" onClick={reload}>Try again</button>
          </div>
        )}
        {!loading && !error && exams.length === 0 && plans.length === 0 && (
          <EmptyState title="Nothing to review">There are no pending exit-exam requests or graduation plans.</EmptyState>
        )}
        {exams.length > 0 && <h2>Exit-exam requests</h2>}
        {exams.map((item) => (
          <section key={item.id} className="card" aria-label={`Exit exam ${item.course.code}`}>
            <h3>{item.student?.fullName ?? 'Unknown student'} · {item.course.code} {item.course.name}</h3>
            <p className="text-muted">Requested by {item.requestedBy?.fullName ?? 'an Advisor'}</p>
            <p>{item.reason}</p>
            <DecisionForm approveLabel={{ value: 'approved', label: 'Approve' }} rejectLabel={{ value: 'rejected', label: 'Reject' }}
              onDecide={(decision, note) => decideExam(item, decision, note)} />
          </section>
        ))}
        {plans.length > 0 && <h2>Graduation plans</h2>}
        {plans.map((item) => (
          <section key={item.id} className="card" aria-label={`Graduation plan ${item.student?.fullName ?? ''}`}>
            <h3>{item.student?.fullName ?? 'Unknown student'}</h3>
            <p className="text-muted">Submitted by {item.advisor?.fullName ?? 'an Advisor'}</p>
            <ul>
              {item.termDetails.map((term) => (
                <li key={`${term.academicYear}-${term.season}`}>
                  <strong>{term.academicYear} {term.season}:</strong>{' '}
                  {term.courses.length ? term.courses.map((course) => course.code).join(', ') : 'No courses'}
                </li>
              ))}
            </ul>
            <DecisionForm approveLabel={{ value: 'accepted', label: 'Accept' }} rejectLabel={{ value: 'rejected', label: 'Reject' }}
              onDecide={(decision, note) => decidePlan(item, decision, note)} />
          </section>
        ))}
      </main>
    </div>
  );
}
