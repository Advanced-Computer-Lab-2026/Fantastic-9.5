import { describePreference } from '../utils/preferenceFormat.js';
import { usePreferenceAssistant } from '../hooks/usePreferenceAssistant.js';

const MAX_CHARS = 500;
const MIN_CHARS = 5;

// Schedule Copilot C1: the student describes what they need and reviews AI-suggested preferences.
// `offerings` names the courses of preferred-group suggestions; `onAdd(items)` appends them to the form.
export function PreferenceAssistant({ offerings, canEdit, onAdd }) {
  const assistant = usePreferenceAssistant();
  const { result } = assistant;
  const courses = new Map(offerings.map(({ course }) => [String(course._id), course]));
  const describe = (item) => describePreference({ ...item, course: courses.get(item.course) ?? { code: item.courseCode } });
  const trimmed = assistant.text.trim().length;

  function add() {
    const items = assistant.chosenItems();
    onAdd(items);
    assistant.clear();
  }

  return <section className="card preference-assistant" aria-labelledby="preference-assistant-title">
    <h2 id="preference-assistant-title">Describe in your own words</h2>
    <label className="form-group">
      <span className="form-label">What do you need from your schedule?</span>
      <textarea className="form-input" rows="4" maxLength={MAX_CHARS} value={assistant.text} disabled={!canEdit || assistant.busy}
        onChange={(event) => assistant.setText(event.target.value)}
        aria-describedby="preference-assistant-hint" />
    </label>
    <div className="preference-assistant-meta">
      <p id="preference-assistant-hint" className="preference-muted">
        Example: I work on Tuesday mornings and would like Thursdays off. This text is sent to an AI service, so don’t include personal details.
      </p>
      <p className="preference-muted preference-assistant-count">{assistant.text.length}/{MAX_CHARS}</p>
    </div>
    <div className="preference-assistant-actions">
      <button type="button" className={result ? 'btn-ghost' : 'btn-primary'} disabled={!canEdit || assistant.busy || trimmed < MIN_CHARS}
        onClick={assistant.suggest}>
        {assistant.busy ? 'Reading…' : result ? 'Suggest again' : 'Suggest preferences'}
      </button>
    </div>
    {assistant.error && <p className="alert-error" role="alert">{assistant.error}</p>}

    {result && <div className="preference-assistant-results" aria-live="polite">
      <h3>Suggestions</h3>
      {result.items.length ? <ul className="preference-assistant-list">
        {result.items.map((item, index) => <li key={`${item.kind}-${index}`}>
          <label>
            <input type="checkbox" checked={assistant.selected.includes(index)} onChange={() => assistant.toggle(index)} />
            <span>{describe(item)}</span>
          </label>
          {item.quote && <p className="preference-muted">From your text: “{item.quote}”</p>}
        </li>)}
      </ul> : <p className="preference-muted">No preferences could be read from this text. Try naming days, times or course groups.</p>}
      {result.unmatched.length > 0 && <div className="preference-assistant-unmatched">
        <p>Not turned into preferences:</p>
        <ul>{result.unmatched.map((item) => <li key={item}>{item}</li>)}</ul>
      </div>}
      <p className="preference-muted">Suggestions are added to your list in this order. Nothing is saved until you select Save preferences.</p>
      {result.items.length > 0 && <button type="button" className="btn-primary" disabled={!assistant.selected.length} onClick={add}>
        Add {assistant.selected.length} to my preferences
      </button>}
    </div>}
  </section>;
}
