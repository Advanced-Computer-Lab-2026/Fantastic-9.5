import { BackLink } from './BackLink.jsx';
import './Wizard.css';

// The numbered step bar shared by every creation wizard (offerings, courses, terms).
export function WizardProgress({ steps, step, label }) {
  return <ol className="wizard-progress" aria-label={label} style={{ '--wizard-steps': steps.length }}>
    {steps.map((name, index) => <li key={name} aria-current={index === step ? 'step' : undefined}>
      <span className="wizard-step-number">{index + 1}</span><span>{name}{index < step && <small>Complete</small>}</span>
    </li>)}
  </ol>;
}

// Back on the left, the forward action on the right. The forward button submits the form, so
// Enter in a field moves to the next step the same way a click does.
export function WizardActions({ steps, step, saving, onBack, nextLabel = 'Next', finishLabel, savingLabel = 'Saving…', disabled = false }) {
  const last = step === steps.length - 1;
  return <div className="form-actions wizard-actions">
    {step > 0 && <BackLink label={steps[step - 1].toLowerCase()} disabled={saving} onClick={onBack} />}
    <button className="btn-primary" type="submit" disabled={saving || disabled}>
      {saving ? savingLabel : last ? finishLabel : nextLabel}
    </button>
  </div>;
}

// The last step's summary: one label/value pair per entry, in the order the steps asked for them.
export function WizardReview({ items }) {
  return <dl className="wizard-review">
    {items.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}
  </dl>;
}
