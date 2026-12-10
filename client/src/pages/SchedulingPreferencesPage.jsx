import { useState } from 'react';
import { EmptyState } from '../components/EmptyState.jsx';
import { capitalize } from '../utils/scheduleFormat.js';
import { LoadingState } from '../components/LoadingState.jsx';
import { BackLink } from '../components/BackLink.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { PreferenceItemEditor } from '../components/PreferenceItemEditor.jsx';
import { PreferenceAssistant } from '../components/PreferenceAssistant.jsx';
import { useSchedulingPreferences } from '../hooks/useSchedulingPreferences.js';
import './SchedulingPreferencesPage.css';

function dateLabel(value) {
  return value ? new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'Not configured';
}

export function SchedulingPreferencesPage({ onBack }) {
  const preferences = useSchedulingPreferences();
  const [describing, setDescribing] = useState(false);
  const [added, setAdded] = useState('');
  const { data, items, note, loading, error, saving, saveError, notice, canEdit } = preferences;

  function addSuggested(suggested) {
    const count = preferences.addItems(suggested);
    setAdded(count ? `Added ${count === 1 ? '1 item' : `${count} items`} to the end of your list. Check the order, then save.`
      : 'Those items are already in your list.');
    return count;
  }
  const locked = saving || !canEdit;
  return <div className="page preferences-page"><Navbar /><main className="page-main preferences-main">
    <BackLink disabled={saving} onClick={onBack} />
    <PageHeader
      title={<>Your scheduling <span className="coral-text">preferences</span></>} />
    {loading && <LoadingState label="Loading your preferences…" />}
    {error && <section className="card"><p className="alert-error" role="alert">{error}</p>
      <button type="button" className="btn-ghost" onClick={preferences.reload}>Try again</button></section>}
    {!loading && !error && data && <>
      {!data.term ? <section className="card">
        <EmptyState title="No active advising term">
          You can edit scheduling preferences when an academic term is active and its advising deadline is still open.
        </EmptyState>
      </section> : <>
        <section className="card preferences-term" aria-label="Active advising term">
          <dl><dt className="data-label">Active advising term</dt>
            <dd><strong>{capitalize(data.term.season)} {data.term.academicYear}</strong></dd>
          </dl>
          <div><span className={`badge ${canEdit ? 'badge-mint' : 'badge-cloud'}`}>{canEdit ? 'Open for preferences' : 'Read only'}</span>
            <p className="preference-muted">Advising deadline: {dateLabel(data.term.advisingDeadline)} (your local time).</p>
            <p className="preference-muted">{data.preference ? `Last saved: ${dateLabel(data.preference.updatedAt)}` : 'No preferences submitted for this term.'}</p>
          </div>
        </section>
        <section className="card preferences-guidance"><h2>Requests, in priority order</h2>
          <p>Preferences are not guaranteed. Mandatory courses, prerequisites, published offerings, capacity, timetable clashes, credit-hour limits and approved extra-hour rules still apply.</p>
          {!canEdit && <p className="preferences-closed" role="status">{data.term.advisingDeadline ? 'The advising deadline has passed. You can view your saved preferences, but changes are closed.'
            : 'An advising deadline needs to be configured before you can edit preferences.'}</p>}
        </section>
        <form onSubmit={(event) => { event.preventDefault(); if (!saving) preferences.save(); }}>
          <fieldset className="preferences-fieldset" disabled={locked}>
            <div className="preferences-layout">
              <section className="card preferences-editor" aria-labelledby="preferences-list-title">
                <div className="preferences-section-heading">
                  <div>
                    <h2 id="preferences-list-title">My preferences</h2>
                    <p className="preference-muted">Your advisor uses this list when building your schedule, top item first.</p>
                  </div>
                  <div className="preferences-heading-actions">
                    <button type="button" className="btn-ghost" aria-expanded={describing}
                      onClick={() => { setAdded(''); setDescribing((open) => !open); }}>Describe in words</button>
                    <button type="button" className="btn-ghost" onClick={() => { setAdded(''); preferences.add(); }}>Add preference</button>
                  </div>
                </div>
                {describing && <PreferenceAssistant offerings={data.offerings} canEdit={canEdit} onAdd={addSuggested}
                  onClose={() => setDescribing(false)} />}
                {added && <p className="preferences-added" role="status">{added}</p>}
                {items.length ? <ol className="preferences-list">{items.map((item, index) => <PreferenceItemEditor key={item.key}
                  item={item} index={index} count={items.length} options={data} onChange={(changes) => preferences.changeItem(item.key, changes)}
                  onMove={(direction) => preferences.move(index, direction)} onRemove={() => preferences.remove(item.key)} />)}</ol>
                  : <p className="preference-empty">No preferences yet. Add one, or use Describe in words to get suggestions.</p>}
              </section>
              <section className="card preferences-note" aria-labelledby="preferences-note-title">
                <h2 id="preferences-note-title">Anything else for your advisor? <span className="preferences-optional">Optional</span></h2>
                <p className="preference-muted">For things the list can’t say, like work hours or a long commute. Saved with your preferences and read by your advisor.</p>
                <label className="form-group">
                  <span className="visually-hidden">Note for your advisor</span>
                  <textarea className="form-input" rows="4" maxLength={data.maxNoteLength} value={note}
                    onChange={(event) => preferences.changeNote(event.target.value)} aria-describedby="preferences-note-count" />
                </label>
                <p id="preferences-note-count" className="preference-muted preferences-note-count">{note.length}/{data.maxNoteLength}</p>
              </section>
            </div>
          </fieldset>
          {saveError && <p className="alert-error" role="alert">{saveError}</p>}
          {notice && <p className="alert-success" role="status">{notice}</p>}
          <div className="preferences-actions">
            <button type="button" className="btn-ghost" disabled={saving} onClick={preferences.reload}>Reload saved preferences (discard edits)</button>
            <button type="submit" className="btn-primary" disabled={locked || saving}>{saving ? 'Saving…' : 'Save preferences'}</button>
          </div>
        </form>
      </>}
    </>}
  </main></div>;
}
