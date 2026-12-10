import { useState } from 'react';
import { describePreference } from '../utils/preferenceFormat.js';
import { usePreferenceAssistant } from '../hooks/usePreferenceAssistant.js';

const MIN_CHARS = 5;
const MAX_CHARS = 1000;

// Schedule Copilot C1, a second way to add to the ranked list: the student describes what they need, reviews
// the suggested items (each with the words it came from) and adds the ones they want. The description itself
// is never saved; only the added items are. `offerings` names the courses of preferred-group suggestions;
// `onAdd(items)` appends them and returns how many were new; `onClose` hides the panel.
export function PreferenceAssistant({ offerings, canEdit, onAdd, onClose }) {
  const assistant = usePreferenceAssistant();
  const [text, setText] = useState('');
  const { result } = assistant;
  const courses = new Map(offerings.map(({ course }) => [String(course._id), course]));
  const describe = (item) => describePreference({ ...item, course: courses.get(item.course) ?? { code: item.courseCode } });

  function add() {
    onAdd(assistant.chosenItems());
    onClose();
  }

  return <div className="preference-assistant" role="group" aria-labelledby="preference-assistant-title">
    <h3 id="preference-assistant-title">Describe in words</h3>
    <p className="preference-muted">
      Write what you need and get suggested items for your list. This text is only used to make suggestions and
      isn’t saved or shown to your advisor. It is sent to an AI service, so leave out personal details.
    </p>
    <label className="form-group">
      <span className="visually-hidden">Describe what you need from your schedule</span>
      <textarea className="form-input" rows="3" maxLength={MAX_CHARS} value={text} disabled={!canEdit || assistant.busy}
        onChange={(event) => { setText(event.target.value); assistant.dismissError(); }}
        placeholder="For example: I'd like Thursdays off, no classes before 10am, and tutorial group 2 for CSEN 301." />
    </label>
    <div className="preference-assistant-actions">
      <button type="button" className={result ? 'btn-ghost' : 'btn-primary'} disabled={!canEdit || assistant.busy || text.trim().length < MIN_CHARS}
        onClick={() => assistant.suggest(text.trim())}>
        {assistant.busy ? 'Reading…' : result ? 'Suggest again' : 'Suggest items'}
      </button>
      <button type="button" className="btn-ghost" disabled={assistant.busy} onClick={onClose}>Cancel</button>
    </div>
    {assistant.error && <p className="alert-error" role="alert">{assistant.error}</p>}

    {result && <div className="preference-assistant-results" aria-live="polite">
      <h4>Suggested items</h4>
      {result.items.length ? <ul className="preference-assistant-list">
        {result.items.map((item, index) => <li key={`${item.kind}-${index}`}>
          <label>
            <input type="checkbox" checked={assistant.selected.includes(index)} onChange={() => assistant.toggle(index)} />
            <span>{describe(item)}</span>
          </label>
          {item.quote && <p className="preference-muted">From: “{item.quote}”</p>}
        </li>)}
      </ul> : <p className="preference-muted">No list items could be read from this. Try naming days, times or course groups.</p>}
      {result.unmatched.length > 0 && <div className="preference-assistant-unmatched">
        <p>Can’t be a list item (add it to the note for your advisor if it matters):</p>
        <ul>{result.unmatched.map((item) => <li key={item}>{item}</li>)}</ul>
      </div>}
      {result.items.length > 0 && <div className="preference-assistant-actions">
        <button type="button" className="btn-primary" disabled={!assistant.selected.length} onClick={add}>
          Add {assistant.selected.length} to my list
        </button>
      </div>}
    </div>}
  </div>;
}
