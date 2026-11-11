import { useState } from 'react';
import { useConfirm } from '../hooks/useConfirm.js';
import { ConfirmDialog } from './ConfirmDialog.jsx';

const choices = {
  payNow: { label: 'Pay now', description: 'Pay the full approved amount using your wallet or a payment gateway. Extra hours become active only after successful payment.' },
  deferred: { label: 'Next university installment', description: 'Choose to add the approved amount to your next university installment. A separate installment confirmation is required to create the charge and activate the hours.' },
};

export function ExtraHoursSettlementForm({ request, options, saving, onConfirm }) {
  const [option, setOption] = useState('');
  const { confirm, dialogProps } = useConfirm();
  async function submit(event) {
    event.preventDefault();
    if (!option || saving) return;
    const agreed = await confirm({ title: 'Confirm payment choice?',
      message: `Select ${choices[option].label} for this approved request? This saves your choice; no money is collected and no extra hours are activated yet.`,
      confirmLabel: 'Confirm choice', cancelLabel: 'Keep reviewing' });
    if (agreed) await onConfirm(request, option);
  }
  if (!request.canChoose) return <div className="extra-hours-choice-result" role="status">
    <h3>{choices[request.settlementOption]?.label ?? request.choiceStatus}</h3>
    <p>{request.choiceStatus === 'Unavailable' ? 'This request is no longer available for a payment choice.'
      : request.choiceStatus === 'Extra hours active' ? 'This request has already been activated. No new payment choice is needed.'
      : request.settlementOption === 'payNow' ? 'Your choice is saved. Payment is still required; this is not a payment receipt.'
      : 'Your choice is saved. The installment charge still needs confirmation; this is not a deferred-payment confirmation.'}</p>
  </div>;
  return <><form onSubmit={submit}>
    <fieldset className="form-section" disabled={saving}>
      <legend>How would you like to settle this request?</legend>
      <p className="form-hint">Selecting an option does not save it. Review your choice, then confirm.</p>
      <div className="extra-hours-choices">{options.map((value) => <label key={value} className="extra-hours-choice">
        <input type="radio" name={`settlement-${request._id}`} value={value} checked={option === value}
          onChange={() => setOption(value)} required />
        <span><strong>{choices[value].label}</strong><span>{choices[value].description}</span></span>
      </label>)}</div>
    </fieldset>
    <div className="form-actions"><button type="submit" className="btn-primary" disabled={saving || !option}>
      {saving ? 'Saving choice…' : 'Review payment choice'}</button></div>
  </form><ConfirmDialog {...dialogProps} /></>;
}
