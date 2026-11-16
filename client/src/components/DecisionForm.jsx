import { useId, useState } from 'react';

// A Coordinator's decision with the required response note (#109 exit exams, #113 graduation plans).
// `options` is [{ value, label, primary }]; `onDecide(value, note)` may throw, and its message is shown.
export function DecisionForm({ options, onDecide }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const noteId = useId();
  const decide = async (value) => {
    if (!note.trim()) { setError('A response note is required.'); return; }
    setBusy(true); setError('');
    try { await onDecide(value, note.trim()); }
    catch (failure) { setError(failure.message); setBusy(false); }
  };
  return (
    <div className="decision-form">
      <label className="form-label" htmlFor={noteId}>Response note</label>
      <textarea id={noteId} className="form-input" rows={2} maxLength={1000} value={note} disabled={busy}
        onChange={(event) => setNote(event.target.value)} />
      {error && <p className="alert-error" role="alert">{error}</p>}
      <div className="decision-form-actions">
        {options.map((option) => (
          <button key={option.value} type="button" className={`${option.primary ? 'btn-primary' : 'btn-ghost'} btn-sm`}
            disabled={busy} onClick={() => decide(option.value)}>{option.label}</button>
        ))}
      </div>
    </div>
  );
}
