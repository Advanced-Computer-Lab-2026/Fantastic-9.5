import { useState } from 'react';
import { describePreference } from '../utils/preferenceFormat.js';
import { usePreferenceAssistant } from '../hooks/usePreferenceAssistant.js';

const MIN_CHARS = 5;

// The student's note for their Advisor, with Schedule Copilot C1 built in: "Suggest preferences" reads the
// note and offers ranked-list items, each with the words it came from. The note itself is saved with the
// form either way, and Copilot reads whatever is left in it when the Advisor builds the schedule.
// `offerings` names the courses of preferred-group suggestions; `onAdd(items)` appends them and returns how many were new.
export function PreferenceAssistant({ note, onNoteChange, maxLength, offerings, canEdit, onAdd }) {
  const assistant = usePreferenceAssistant();
  const [added, setAdded] = useState('');
  const { result } = assistant;
  const courses = new Map(offerings.map(({ course }) => [String(course._id), course]));
  const describe = (item) => describePreference({ ...item, course: courses.get(item.course) ?? { code: item.courseCode } });
  const trimmed = note.trim().length;

  function suggest() {
    setAdded('');
    assistant.suggest(note.trim());
  }

  function add() {
    const count = onAdd(assistant.chosenItems());
    assistant.clear();
    setAdded(count
      ? `Added ${count === 1 ? '1 preference' : `${count} preferences`} to the end of your list. Check the order, then save.`
      : 'Those preferences are already in your list.');
  }

  return <section className="card preference-assistant" aria-labelledby="preference-note-title">
    <h2 id="preference-note-title">Note for your advisor</h2>
    <p className="preference-muted preference-assistant-intro">
      Explain anything the list can’t, like work hours or a long commute. Your advisor reads it when building your schedule.
    </p>
    <label className="form-group">
      <span className="visually-hidden">Note for your advisor</span>
      <textarea className="form-input" rows="5" maxLength={maxLength} value={note}
        onChange={(event) => { onNoteChange(event.target.value); assistant.dismissError(); }}
        placeholder="For example: I work at a café on Tuesday mornings and would like Thursdays off."
        aria-describedby="preference-note-count" />
    </label>
    <p id="preference-note-count" className="preference-muted preference-assistant-count">{note.length}/{maxLength}</p>

    <div className="preference-assistant-suggest">
      <button type="button" className="btn-ghost" disabled={!canEdit || assistant.busy || trimmed < MIN_CHARS} onClick={suggest}>
        {assistant.busy ? 'Reading your note…' : result ? 'Suggest again' : 'Suggest preferences'}
      </button>
      <p className="preference-muted">Adds items to your list from the note. Your list is what counts: editing the note later doesn’t change it. The note is sent to an AI service, so leave out personal details.</p>
    </div>
    {assistant.error && <p className="alert-error" role="alert">{assistant.error}</p>}
    {added && <p className="preference-assistant-added" role="status">{added}</p>}

    {result && <div className="preference-assistant-results" aria-live="polite">
      <h3>Suggestions</h3>
      {result.items.length ? <ul className="preference-assistant-list">
        {result.items.map((item, index) => <li key={`${item.kind}-${index}`}>
          <label>
            <input type="checkbox" checked={assistant.selected.includes(index)} onChange={() => assistant.toggle(index)} />
            <span>{describe(item)}</span>
          </label>
          {item.quote && <p className="preference-muted">From your note: “{item.quote}”</p>}
        </li>)}
      </ul> : <p className="preference-muted">No preferences could be read from the note. Try naming days, times or course groups.</p>}
      {result.unmatched.length > 0 && <div className="preference-assistant-unmatched">
        <p>Stays in the note for your advisor:</p>
        <ul>{result.unmatched.map((item) => <li key={item}>{item}</li>)}</ul>
      </div>}
      <div className="preference-assistant-result-actions">
        {result.items.length > 0 && <button type="button" className="btn-primary" disabled={!assistant.selected.length} onClick={add}>
          Add {assistant.selected.length} to my list
        </button>}
        <button type="button" className="btn-ghost" onClick={assistant.clear}>Dismiss</button>
      </div>
    </div>}
  </section>;
}
