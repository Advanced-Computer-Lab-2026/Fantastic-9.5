import { LoadingState } from '../components/LoadingState.jsx';
import { BackLink } from '../components/BackLink.jsx';
import { useState } from 'react';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { PreferenceItemEditor } from '../components/PreferenceItemEditor.jsx';
import { SectionTabs } from '../components/SectionTabs.jsx';
import { useSchedulingPreferences } from '../hooks/useSchedulingPreferences.js';
import './SchedulingPreferencesPage.css';

const TABS = [{ id: 'preferences', label: 'My preferences' }, { id: 'note', label: 'Optional note' }];

function dateLabel(value) {
  return value ? new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'Not configured';
}

export function SchedulingPreferencesPage({ onBack }) {
  const preferences = useSchedulingPreferences();
  const [tab, setTab] = useState('preferences');
  const { data, items, note, loading, error, saving, saveError, notice, canEdit } = preferences;
  const locked = saving || !canEdit;
  return <div className="page preferences-page"><Navbar /><main className="page-main preferences-main">
    <BackLink disabled={saving} onClick={onBack} />
    <PageHeader badge={<span className="badge badge-butter">Advising student</span>}
      title={<>Your scheduling <span className="coral-text">preferences</span></>}
      subtitle="Share what works for you. Rank your requests with the most important first." />
    {loading && <LoadingState label="Loading your preferences…" />}
    {error && <section className="card"><p className="alert-error" role="alert">{error}</p>
      <button type="button" className="btn-ghost" onClick={preferences.reload}>Try again</button></section>}
    {!loading && !error && data && <>
      <section className="card preferences-term">
        <label className="form-group"><span className="form-label">Academic term</span>
          <select className="form-input" disabled={saving || !data.terms.length} value={data.term?._id ?? ''} onChange={(event) => preferences.changeTerm(event.target.value)}>
            {!data.terms.length && <option value="">No academic terms configured</option>}
            {data.terms.map((term) => <option key={term._id} value={term._id}>{term.academicYear} · {term.season}</option>)}
          </select>
        </label>
        {data.term && <div><span className={`badge ${canEdit ? 'badge-mint' : 'badge-cloud'}`}>{canEdit ? 'Open for preferences' : 'Read only'}</span>
          <p className="preference-muted">Advising deadline: {dateLabel(data.term.advisingDeadline)} (your local time).</p>
          <p className="preference-muted">{data.preference ? `Last saved: ${dateLabel(data.preference.updatedAt)}` : 'No preferences submitted for this term.'}</p>
        </div>}
      </section>
      {!data.term ? <section className="card preference-empty">An Administrator needs to configure an academic term before you can submit preferences.</section> : <>
        <section className="card preferences-guidance"><h2>Requests, in priority order</h2>
          <p>Preferences are not guaranteed. Mandatory courses, prerequisites, published offerings, capacity, timetable clashes, credit-hour limits and approved extra-hour rules still apply.</p>
          {!canEdit && <p className="preferences-closed" role="status">The advising deadline has passed. You can view your saved preferences, but changes are closed.</p>}
        </section>
        {notice && <p className="alert-success" role="status">{notice}</p>}
        <SectionTabs label="Preference sections" tabs={TABS} active={tab} onChange={setTab} />
        <form onSubmit={(event) => { event.preventDefault(); preferences.save(); }}>
          <fieldset className="preferences-fieldset" disabled={locked}>
            {tab === 'preferences' && <section className="card preferences-editor"><div className="preferences-section-heading"><h2>My preferences</h2>
              <button type="button" className="btn-ghost" onClick={preferences.add}>Add preference</button></div>
              {items.length ? <ol className="preferences-list">{items.map((item, index) => <PreferenceItemEditor key={item.key}
                item={item} index={index} count={items.length} options={data} onChange={(changes) => preferences.changeItem(item.key, changes)}
                onMove={(direction) => preferences.move(index, direction)} onRemove={() => preferences.remove(item.key)} />)}</ol>
                : <p className="preference-empty">No ranked preferences. Add a day, time or course group request, or submit an optional note.</p>}
            </section>}
            {tab === 'note' && <section className="card preferences-note"><label className="form-group"><span className="form-label">Optional note</span>
              <textarea className="form-input" rows="4" maxLength={data.maxNoteLength} value={note} onChange={(event) => preferences.changeNote(event.target.value)}
                placeholder="Anything else you would like your Advisor to consider?" /></label>
              <p className="preference-muted">{note.length}/{data.maxNoteLength} characters</p>
            </section>}
          </fieldset>
          {saveError && <p className="alert-error" role="alert">{saveError}</p>}
          <div className="preferences-actions">
            <button type="button" className="btn-ghost" disabled={saving} onClick={preferences.reload}>Reload saved preferences (discard edits)</button>
            <button type="submit" className="btn-primary" disabled={locked}>{saving ? 'Saving…' : 'Save preferences'}</button>
          </div>
        </form>
      </>}
    </>}
  </main></div>;
}
