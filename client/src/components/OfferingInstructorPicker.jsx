import { useId, useState } from 'react';
import { AdvisorCombobox } from './AdvisorCombobox.jsx';
import { useInstructorSuggestions } from '../hooks/useOfferingCreateData.js';

export function OfferingInstructorPicker({ names, onChange }) {
  const id = useId();
  const suggestions = useInstructorSuggestions();
  const [manual, setManual] = useState('');
  const options = (suggestions.data ?? [])
    .filter(person => !names.includes(person.fullName))
    .map(person => ({ ...person, userId: person._id }));

  function add(name) {
    const clean = name.trim();
    if (clean && !names.some(item => item.toLowerCase() === clean.toLowerCase())) onChange([...names, clean]);
  }

  return <div className="offering-instructors">
    <div className="form-group">
      <label className="form-label" htmlFor={id}>Search instructors</label>
      <AdvisorCombobox id={id} advisors={options} value="" optionLabel="instructor" placeholder="Search by name or GUC email"
        disabled={suggestions.loading || Boolean(suggestions.error)}
        onSelect={selected => add(options.find(person => person.userId === selected).fullName)} />
      {suggestions.loading && <p className="form-hint" role="status">Loading staff suggestions…</p>}
      {suggestions.error && <p className="alert-error" role="alert">{suggestions.error}{' '}
        <button type="button" className="btn-ghost btn-sm" onClick={suggestions.retry}>Try again</button></p>}
    </div>
    <label className="form-group"><span className="form-label">Instructor without an account (optional)</span>
      <input className="form-input" value={manual} onChange={event => setManual(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Enter') { event.preventDefault(); add(manual); setManual(''); }
        }} />
    </label>
    <div className="form-actions"><button type="button" className="btn-ghost" disabled={!manual.trim()}
      onClick={() => { add(manual); setManual(''); }}>Add instructor by name</button></div>
    <p className="form-label">Selected instructors</p>
    {names.length ? <ul className="offering-instructor-list">{names.map(name => <li key={name}>
      <span>{name}</span><button type="button" className="btn-ghost btn-sm" aria-label={`Remove ${name}`}
        onClick={() => onChange(names.filter(item => item !== name))}>Remove</button>
    </li>)}</ul> : <p className="form-hint">None selected. You can save an unpublished offering without an instructor.</p>}
  </div>;
}
