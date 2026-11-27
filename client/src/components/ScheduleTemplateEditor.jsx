import { useEffect, useMemo, useState } from 'react';
import { useConfirm } from '../hooks/useConfirm.js';
import { useScheduleTemplate } from '../hooks/useScheduleTemplate.js';
import { capitalize } from '../utils/scheduleFormat.js';
import { replaceRoute } from '../utils/navigation.js';
import { BackLink } from './BackLink.jsx';
import { ConfirmDialog } from './ConfirmDialog.jsx';
import { EmptyState } from './EmptyState.jsx';
import { Icon } from './Icon.jsx';
import { IconButton } from './IconButton.jsx';
import { LoadingState } from './LoadingState.jsx';
import { PageHeader } from './PageHeader.jsx';
import { Select } from './Select.jsx';
import { TemplateCoursePicker } from './TemplateCoursePicker.jsx';
import { TemplateWeekPreview } from './TemplateWeekPreview.jsx';
import { isUsable, meetingsClash, templateMeetings } from '../utils/templateSchedule.js';

const termLabel = (term) => (term ? `${capitalize(term.season)} ${term.academicYear}` : '');
const NOTICES = {
  created: 'Template created and published. Students in this study group can now be assigned to it.',
  draft: 'Template saved as a draft. Publish it when it is ready for student assignment.',
};

// #28 create / #29 update one study-group template, as a single builder page: who it is for, its courses
// and groups, a live week preview, and a bar with the save actions that stays in view.
export function ScheduleTemplateEditor({ templateId = '', onBack }) {
  const template = useScheduleTemplate(templateId);
  const { confirm, dialogProps } = useConfirm();
  const editing = Boolean(templateId);
  const { scope, options, entries, loading, saving, loadError, saveError, dirty } = template;
  const [notice, setNotice] = useState(() => NOTICES[new URLSearchParams(window.location.hash.split('?')[1]).get('saved')] ?? '');
  const ready = scope.term && scope.major && scope.semester;
  const groupLocked = Boolean(template.initial?.hasAssignedSchedules);
  const savedPublished = Boolean(template.initial?.template.isPublished);

  // The ?saved= flag only carries the notice across the create → edit hand-over; drop it from the address.
  useEffect(() => {
    if (window.location.hash.includes('?saved=')) replaceRoute(window.location.hash.slice(1).split('?')[0]);
  }, []);

  // Leaving with unsaved edits asks first (the in-app Back control; the browser asks on reload/close).
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const selected = options.offerings.filter((offering) => entries.some((entry) => entry.offering === offering._id));
  const meetings = useMemo(() => templateMeetings(options.offerings, entries), [options.offerings, entries]);
  const clashes = meetingsClash(meetings);
  const incomplete = selected.filter((offering) => {
    const entry = entries.find((item) => item.offering === offering._id);
    return !isUsable(offering) || !offering.requiredSlotTypes.every((type) => offering.slots.some((slot) =>
      slot._id === entry[`${type}Slot`] && slot.type === type && slot.sessions.length > 0))
      || Object.keys(entry).some((key) => key.endsWith('Slot') && !offering.requiredSlotTypes.includes(key.slice(0, -4)));
  });
  const hours = selected.reduce((sum, offering) => sum + offering.course.creditHours, 0);
  const groupValid = /^[1-9]\d*$/.test(String(template.groupNumber));
  const blocker = !ready ? 'Choose the term, major and semester.'
    : !groupValid ? 'Enter the study group number.'
      : entries.length === 0 ? 'Add at least one course.'
        : incomplete.length ? `Choose every group for ${incomplete.map((offering) => offering.course.code).join(', ')}.`
          : clashes ? 'Two chosen groups overlap. Pick different groups.' : '';
  const canSave = !blocker && !loading && !loadError && !saving;

  async function save(publish) {
    setNotice('');
    const result = await template.submit(publish);
    if (!result) return;
    if (!editing) {
      // Swap this history entry for the new template's own address, so Back skips the empty create form.
      replaceRoute(`templates/${result._id}?saved=${result.isPublished ? 'created' : 'draft'}`);
      return;
    }
    setNotice(publish === false && savedPublished ? 'Template unpublished. It is no longer offered for student assignment.'
      : publish && !savedPublished ? 'Changes saved and the template is published.' : 'Changes saved.');
    template.reloadSaved();
  }

  async function discard() {
    if (!await confirm({ title: 'Discard your changes?', confirmLabel: 'Discard changes', cancelLabel: 'Keep editing', destructive: true,
      message: editing ? 'The template goes back to its last saved version.' : 'Everything you entered for this new template is cleared.' })) return;
    setNotice('');
    template.discard();
  }

  async function back() {
    if (dirty && !await confirm({ title: 'Leave without saving?', confirmLabel: 'Leave without saving', cancelLabel: 'Keep editing',
      destructive: true, message: 'Your unsaved changes to this template will be lost.' })) return;
    onBack();
  }

  const saved = template.initial?.template;
  const title = editing && saved
    ? <>{saved.major} · Semester {saved.semester} · <span className="coral-text">Group {saved.groupNumber}</span></>
    : <>New schedule <span className="coral-text">template</span></>;

  const header = <>
    <BackLink label="templates" onClick={back} />
    <PageHeader title={title} badge={editing && saved ? <span className="template-header-meta">
      <span className={`badge ${savedPublished ? 'badge-mint' : 'badge-butter'}`}>{savedPublished ? 'Published' : 'Draft'}</span>
      <span>{termLabel(options.terms.find((term) => term._id === saved.term))}</span>
    </span> : null} />
    <ConfirmDialog {...dialogProps} />
  </>;

  if (editing && !template.initial) {
    return <>{header}{loading ? <LoadingState label="Loading the template…" rows={4} />
      : <EmptyState title="Couldn't open this template" action={<button type="button" className="btn-primary" onClick={template.reloadSaved}>Try again</button>}>
        {loadError}</EmptyState>}</>;
  }

  return <>
    {header}
    {notice && <p className="alert-success template-notice" role="status">{notice}</p>}
    {loadError && <div className="alert-error" role="alert">{loadError}{' '}
      <button type="button" className="link-button" onClick={editing && template.detailError ? template.reloadSaved : template.refresh}>Try again</button>
    </div>}
    <form className="template-builder" onSubmit={(event) => { event.preventDefault(); if (canSave) save(editing ? undefined : true); }}>
      <fieldset disabled={saving} className="template-fieldset">
        <section className="card template-section" aria-labelledby="template-scope-title">
          <div className="template-section-head">
            <span className="template-step" aria-hidden="true">1</span>
            <div>
              <h2 id="template-scope-title">Study group</h2>
              <p className="template-muted">Who this template is for.</p>
            </div>
          </div>
          <div className="template-scope-grid">
            <label className="form-group"><span className="form-label">Academic term</span>
              <Select required disabled={groupLocked} value={scope.term} onChange={(value) => template.changeScope('term', value)}
                placeholder="Choose a term" options={options.terms.map((item) => ({ value: item._id, label: termLabel(item) }))} />
            </label>
            <label className="form-group"><span className="form-label">Major</span>
              <Select required disabled={groupLocked} value={scope.major} onChange={(value) => template.changeScope('major', value)}
                placeholder="Choose a major" options={options.majors.map((major) => ({ value: major, label: major }))} />
            </label>
            <label className="form-group"><span className="form-label">Semester</span>
              <Select required disabled={groupLocked} value={scope.semester} onChange={(value) => template.changeScope('semester', value)}
                placeholder="Choose a semester" options={options.semesters.map((semester) => ({ value: String(semester), label: `Semester ${semester}` }))} />
            </label>
            <label className="form-group"><span className="form-label">Study group number</span>
              <input className="form-input" type="number" min="1" step="1" required disabled={groupLocked} value={template.groupNumber}
                onChange={(event) => template.setGroupNumber(event.target.value)} placeholder="e.g. 3" />
            </label>
          </div>
          {groupLocked && <p className="template-lock"><Icon name="lock" size={16} />Students are assigned to this group, so its term, major, semester, number and published status are locked. Course and group changes apply to future assignments only.</p>}
          {!loading && !loadError && options.terms.length === 0 && <p className="template-muted">No academic terms yet. Ask an Administrator to create a term first.</p>}
        </section>

        <section className="card template-section" aria-labelledby="template-courses-title" aria-busy={loading}>
          <div className="template-section-head">
            <span className="template-step" aria-hidden="true">2</span>
            <div>
              <h2 id="template-courses-title">Courses and groups</h2>
              <p className="template-muted">Tick each course, then choose its lecture, tutorial and lab groups. Templates do not reserve seats.</p>
            </div>
            {ready && <IconButton icon="refresh" label="Refresh offerings" busy={loading} onClick={template.refresh} className="template-section-action" />}
          </div>
          {!ready ? <p className="template-placeholder"><Icon name="layers" size={20} />Choose a term, major and semester to see the published courses for this group.</p>
            : loading ? <LoadingState label="Loading published courses…" rows={3} />
              : loadError ? <p className="template-placeholder">Courses could not be loaded. Use Try again above.</p>
                : options.offerings.length === 0 ? <p className="template-placeholder"><Icon name="alert" size={20} />No published offerings match this major and semester. Ask an Administrator to publish them.</p>
                  : <TemplateCoursePicker offerings={options.offerings} entries={entries} onToggle={template.toggleCourse} onSlotChange={template.changeSlot} />}
        </section>

        <TemplateWeekPreview meetings={meetings} clashes={clashes} weekDays={options.weekDays} step={3} />
      </fieldset>

      <div className="template-action-bar" role="region" aria-label="Save template">
        <div className="template-action-summary">
          <strong>{entries.length} {entries.length === 1 ? 'course' : 'courses'} · {hours} credit hours</strong>
          {saveError ? <span className="template-action-error" role="alert">{saveError}</span>
            : blocker ? <span className="template-action-hint">{blocker}</span>
              : editing && !dirty ? <span className="template-action-hint">No unsaved changes</span>
              : <span className="template-action-ready"><Icon name="check" size={16} />Ready to save</span>}
        </div>
        <div className="template-action-buttons">
          <button type="button" className="btn-ghost" disabled={!dirty || saving} onClick={discard}>Discard changes</button>
          {!editing && <>
            <button type="button" className="btn-ghost" disabled={!canSave} onClick={() => save(false)}>Save as draft</button>
            <button type="submit" className="btn-primary" disabled={!canSave}>{saving ? 'Saving…' : 'Create & publish'}</button>
          </>}
          {editing && !savedPublished && <>
            <button type="button" className="btn-ghost" disabled={!canSave || !dirty} onClick={() => save(false)}>Save draft</button>
            <button type="button" className="btn-primary" disabled={!canSave} onClick={() => save(true)}>{saving ? 'Saving…' : 'Save & publish'}</button>
          </>}
          {editing && savedPublished && <>
            {!groupLocked && <button type="button" className="btn-ghost" disabled={!canSave} onClick={() => save(false)}>Unpublish</button>}
            <button type="submit" className="btn-primary" disabled={!canSave || !dirty}>{saving ? 'Saving…' : 'Save changes'}</button>
          </>}
        </div>
      </div>
    </form>
  </>;
}
