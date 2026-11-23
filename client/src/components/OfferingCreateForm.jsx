import { useEffect, useState } from 'react';
import { CourseTypeBadge } from './CourseTypeBadge.jsx';
import { getCoursesApi } from '../api/coursesApi.js';
import { createOfferingApi, getCourseRequirementsApi, listOfferingsApi } from '../api/courseOfferingsApi.js';
import { SessionsEditor } from './SessionsEditor.jsx';
import { blankSession, capitalize } from '../utils/scheduleFormat.js';

const groupKey = (group) => `${group.major}-${group.semester}`;

// #22: a catalogue course + term, its eligible groups and every lecture, tutorial and lab group.
export function OfferingCreateForm({ terms, onCreated }) {
  const [courseSearch, setCourseSearch] = useState('');
  const [courses, setCourses] = useState(null);
  const [offeredIds, setOfferedIds] = useState(new Set());
  const [requirements, setRequirements] = useState(null);
  const [termId, setTermId] = useState('');
  const [instructors, setInstructors] = useState('');
  const [eligible, setEligible] = useState([]);
  const [isPublished, setIsPublished] = useState(false);
  const [slots, setSlots] = useState([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // The whole catalogue is loaded once (the API pages at 100) and filtered in the browser.
  useEffect(() => {
    let current = true;
    (async () => {
      const all = [];
      for (let page = 1, pages = 1; page <= pages; page += 1) {
        const data = await getCoursesApi({ page, limit: 100 });
        all.push(...data.items);
        pages = data.pages;
      }
      if (current) setCourses(all);
    })().catch((requestError) => current && setError(requestError.message));
    return () => { current = false; };
  }, []);

  // Courses that already have an offering in the chosen term cannot be offered twice.
  useEffect(() => {
    if (!termId) return undefined;
    let current = true;
    listOfferingsApi({ termId })
      .then((offerings) => current && setOfferedIds(new Set(offerings.map((offering) => offering.course._id))))
      .catch(() => current && setOfferedIds(new Set()));
    return () => { current = false; };
  }, [termId]);

  async function chooseCourse(courseId) {
    setError('');
    if (!courseId) { setRequirements(null); setSlots([]); setEligible([]); return; }
    try {
      const data = await getCourseRequirementsApi(courseId);
      setRequirements(data);
      setEligible(data.eligibleGroups.map(groupKey));
      // One group per type with the number of weekly sessions the curriculum requires.
      setSlots(data.slotTypes.map(({ type, sessions }) => ({
        type, groupNumber: 1, capacity: '', sessions: Array.from({ length: sessions }, blankSession),
      })));
    } catch (requestError) { setError(requestError.message); }
  }

  const termSeason = terms.find((term) => term._id === termId)?.season;
  const seasonMismatch = Boolean(requirements && termSeason && !requirements.offeringSeasons.includes(termSeason));

  const search = courseSearch.trim().toLowerCase();
  const visibleCourses = (courses ?? []).filter((course) => !search
    || `${course.code} ${course.name}`.toLowerCase().includes(search));
  function unavailableReason(course) {
    if (!termId) return '';
    if (offeredIds.has(course._id)) return 'Already has an offering this term';
    if (termSeason && !course.offeringSeasons.includes(termSeason)) return `Not offered in ${termSeason}`;
    return '';
  }

  const updateSlot = (index, patch) => setSlots((current) => current.map((slot, i) => (i === index ? { ...slot, ...patch } : slot)));
  function addGroup(type) {
    const required = requirements.slotTypes.find((item) => item.type === type);
    const next = Math.max(0, ...slots.filter((slot) => slot.type === type).map((slot) => slot.groupNumber)) + 1;
    setSlots((current) => [...current, { type, groupNumber: next, capacity: '',
      sessions: Array.from({ length: required.sessions }, blankSession) }]);
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      const created = await createOfferingApi({
        courseId: requirements.course._id,
        termId,
        instructors: instructors.split(',').map((name) => name.trim()).filter(Boolean),
        eligibleGroups: requirements.eligibleGroups.filter((group) => eligible.includes(groupKey(group))),
        isPublished,
        slots: slots.map((slot) => ({ ...slot, capacity: Number(slot.capacity) })),
      });
      onCreated(created);
    } catch (requestError) { setError(requestError.message); } finally { setSaving(false); }
  }

  return (
    <form className="offering-form" onSubmit={submit}>
      <div className="offering-step">
        <div className="offering-step-heading"><div><span className="form-label">Step 1 of 3</span><h3>Choose the course and term</h3></div></div>

        <label className="form-group term-field"><span className="form-label">1. Academic term</span>
          <select className="form-input" required value={termId} onChange={(event) => setTermId(event.target.value)}>
            <option value="">Select a term</option>
            {terms.map((term) => <option key={term._id} value={term._id}>{term.academicYear} · {capitalize(term.season)}</option>)}
          </select>
        </label>
        <div className="course-picker">
          <span className="form-label">2. Catalogue course</span>
          {requirements ? (
            <div className="selected-course" role="status">
              <div>
                <strong>{requirements.course.code} · {requirements.course.name}</strong>
                <small>
                  <CourseTypeBadge type={requirements.course.type} /> {requirements.course.creditHours} credit hours · offered in {requirements.offeringSeasons.map(capitalize).join(', ')}
                </small>
              </div>
              <button type="button" className="btn-ghost btn-sm" onClick={() => chooseCourse('')}>Change course</button>
            </div>
          ) : (
            <>
              <input type="search" className="form-input picker-search" value={courseSearch} aria-label="Search the course catalogue"
                onChange={(event) => setCourseSearch(event.target.value)}
                placeholder="Search by code or title, e.g. CSEN 503" />
              <div className="picker-results" role="listbox" aria-label="Catalogue courses">
                {courses === null ? <p className="picker-empty">Loading catalogue courses...</p>
                  : visibleCourses.length === 0
                    ? <p className="picker-empty">No catalogue course matches “{courseSearch.trim()}”.</p>
                    : visibleCourses.map((course) => {
                      const reason = unavailableReason(course);
                      return (
                        <button type="button" role="option" aria-selected="false" aria-disabled={Boolean(reason)} disabled={Boolean(reason)}
                          key={course._id} className="pick-row" onClick={() => chooseCourse(course._id)}>
                          <span><strong>{course.code}</strong><small>{course.name}</small></span>
                          <span className="picker-meta">{reason || <><CourseTypeBadge type={course.type} /> {course.creditHours} cr</>}</span>
                        </button>
                      );
                    })}
              </div>
              <p className="text-muted">{courses ? `${visibleCourses.length} of ${courses.length} courses shown. ` : ''}Click a course to select it{termId ? '; courses that cannot run in this term are greyed out' : ''}.</p>
            </>
          )}
        </div>

        {seasonMismatch && (
          <p className="alert-error" role="alert">
            {requirements.course.code} is only offered in {requirements.offeringSeasons.map(capitalize).join(' or ')}, so it cannot run in a {termSeason} term.
          </p>
        )}
      </div>

      {requirements && (
        <>
          <div className="offering-step">
            <div className="offering-step-heading"><div><span className="form-label">Step 2 of 3</span><h3>Instructors and eligibility</h3></div></div>
            <div className="edit-grid">
              <label className="form-group"><span className="form-label">Instructor(s)</span>
                <input className="form-input" value={instructors} onChange={(event) => setInstructors(event.target.value)} placeholder="e.g. Dr. Amr Talaat, Dr. Sara Nabil" />
              </label>
            </div>
            <fieldset className="group-fieldset">
              <legend>Eligible major and semester groups</legend>
              {requirements.eligibleGroups.map((group) => (
                <label className="check-option" key={groupKey(group)}>
                  <input type="checkbox" checked={eligible.includes(groupKey(group))}
                    onChange={(event) => setEligible((current) => (event.target.checked
                      ? [...current, groupKey(group)] : current.filter((item) => item !== groupKey(group))))} />
                  {group.major} · semester {group.semester}
                </label>
              ))}
            </fieldset>
          </div>

          <div className="offering-step">
            <div className="offering-step-heading"><div><span className="form-label">Step 3 of 3</span><h3>Lecture, tutorial and lab groups</h3></div></div>
            {requirements.slotTypes.map(({ type, contactHours, sessions }) => (
              <section className="slot-group" key={type}>
                <h4>{capitalize(type)} · {contactHours} contact hours · {sessions} weekly session{sessions === 1 ? '' : 's'} per group</h4>
                {slots.map((slot, index) => slot.type !== type ? null : (
                  <div className="slot-card" key={`${slot.type}-${slot.groupNumber}`}>
                    <div className="edit-grid">
                      <label className="form-group"><span className="form-label">Group number</span>
                        <input className="form-input" type="number" min="1" required value={slot.groupNumber}
                          onChange={(event) => updateSlot(index, { groupNumber: Number(event.target.value) })} />
                      </label>
                      <label className="form-group"><span className="form-label">Maximum capacity</span>
                        <input className="form-input" type="number" min="1" required placeholder="e.g. 40" value={slot.capacity}
                          onChange={(event) => updateSlot(index, { capacity: event.target.value })} />
                      </label>
                    </div>
                    <SessionsEditor label={`${type} group ${slot.groupNumber}`} sessions={slot.sessions}
                      onChange={(next) => updateSlot(index, { sessions: next })} />
                    {slots.filter((item) => item.type === type).length > 1 && (
                      <button type="button" className="btn-danger btn-sm" onClick={() => setSlots((current) => current.filter((_, i) => i !== index))}>
                        Remove group
                      </button>
                    )}
                  </div>
                ))}
                <button type="button" className="btn-ghost btn-sm" onClick={() => addGroup(type)}>Add another {type} group</button>
              </section>
            ))}
            <p className="text-muted">Assigned students start at 0; remaining capacity is calculated by the system.</p>
          </div>

          <label className="check-option">
            <input type="checkbox" checked={isPublished} onChange={(event) => setIsPublished(event.target.checked)} />
            Publish now (a course without a published offering cannot be scheduled)
          </label>
        </>
      )}

      {error && <div className="alert-error" role="alert">{error}</div>}
      <button className="btn-primary offering-save" type="submit" disabled={saving || !requirements || !termId || seasonMismatch}>
        {saving ? 'Creating offering...' : 'Create offering'}
      </button>
    </form>
  );
}
