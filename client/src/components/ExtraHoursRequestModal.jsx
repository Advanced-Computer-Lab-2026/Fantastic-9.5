import { useState, useEffect } from 'react';
import * as extraHoursApi from '../api/extraHoursApi.js';
import { Modal } from './Modal.jsx';
import { FieldError } from './FieldError.jsx';
import { formatExtraHoursCost } from '../utils/extraHoursRequestFormat.js';
import './ExtraHoursModals.css';

const COURSES_ERROR_ID = 'extra-hours-courses-error';

// #83: an Advisor picks the courses that need extra credit hours and sees the itemized price before submitting.
export function ExtraHoursRequestModal({
  isOpen,
  onClose,
  studentId,
  availableCourses = [],
  eligibility,
  onRequestSubmitted,
}) {
  const [selectedCourseIds, setSelectedCourseIds] = useState([]);
  const [pricingPreview, setPricingPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [error, setError] = useState('');
  const [coursesError, setCoursesError] = useState('');

  useEffect(() => {
    if (!selectedCourseIds.length) return undefined;

    let isMounted = true;
    extraHoursApi.previewExtraHoursPricingApi(studentId, selectedCourseIds)
      .then((data) => {
        if (isMounted) {
          setPricingPreview(data);
          setError('');
          setPreviewLoading(false);
        }
      })
      .catch((err) => {
        if (isMounted) {
          setError(err.message);
          setPreviewLoading(false);
        }
      });

    return () => { isMounted = false; };
  }, [studentId, selectedCourseIds]);

  const handleToggleCourse = (courseId) => {
    setError('');
    setCoursesError('');
    setSelectedCourseIds((prev) => {
      const next = prev.includes(courseId)
        ? prev.filter((id) => id !== courseId)
        : [...prev, courseId];
      if (!next.length) setPricingPreview(null);
      else setPreviewLoading(true);
      return next;
    });
  };

  const isProbation = eligibility?.isProbation;
  const maxAllowed = eligibility?.maxAllowedTotalHours ?? 34;
  const currentHours = eligibility?.currentScheduleHours ?? 0;
  const activePricing = selectedCourseIds.length ? pricingPreview : null;
  const totalWithRequest = currentHours + (activePricing?.totalHours ?? 0);
  const overLimit = totalWithRequest > maxAllowed;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitLoading) return;
    if (!selectedCourseIds.length) {
      setCoursesError('Choose at least one course.');
      return;
    }
    if (overLimit) {
      setCoursesError(`These courses bring the schedule to ${totalWithRequest} hours, above the ${maxAllowed}-hour limit. Remove a course.`);
      return;
    }

    try {
      setSubmitLoading(true);
      setError('');
      await extraHoursApi.requestExtraHoursApi(studentId, { courseIds: selectedCourseIds });
      onRequestSubmitted?.();
      onClose();
    } catch (err) {
      setError(err.message || 'The extra-hours request could not be submitted. Try again.');
    } finally {
      setSubmitLoading(false);
    }
  };

  return (
    <Modal open={Boolean(isOpen)} title="Request extra credit hours" onClose={onClose} busy={submitLoading} size="wide">
      {error && <div className="alert-error" role="alert">{error}</div>}

      {isProbation ? (
        <div className="alert-error" role="alert">
          <strong>Not available on probation.</strong> Students on academic probation cannot receive extra credit hours.
        </div>
      ) : (
        <form className="app-modal-body-form" onSubmit={handleSubmit} noValidate>
          <dl className="eh-allowance">
            <div><dt>Standard allowance</dt><dd>{eligibility?.standardHours ?? 18} hours</dd></div>
            <div><dt>Current schedule</dt><dd>{currentHours} hours</dd></div>
            <div><dt>Maximum</dt><dd>{maxAllowed} hours</dd></div>
            <p className="eh-allowance-note">
              {eligibility?.isGraduatingWithinYear
                ? 'Final-year student: the schedule can reach 34 hours in total.'
                : 'Not graduating within a year: at most 3 hours above the standard allowance.'}
            </p>
          </dl>

          <fieldset className="form-section" aria-describedby={coursesError ? COURSES_ERROR_ID : undefined}>
            <legend>Courses that need extra hours</legend>
            {availableCourses.length === 0 ? (
              <p className="eh-empty">There are no other courses this student can add.</p>
            ) : (
              <ul className="eh-course-list">
                {availableCourses.map((c) => {
                  const id = c.courseId ?? c._id;
                  return (
                    <li key={id}>
                      <label className="eh-course-option">
                        <input type="checkbox" checked={selectedCourseIds.includes(id)} onChange={() => handleToggleCourse(id)}
                          aria-invalid={coursesError ? true : undefined} />
                        <span className="eh-course-code">{c.code}</span>
                        <span className="eh-course-name">{c.name}</span>
                        <span className="badge badge-cloud">{c.creditHours} hours</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
            <FieldError id={COURSES_ERROR_ID}>{coursesError}</FieldError>
          </fieldset>

          {previewLoading && <p className="text-muted" role="status">Calculating the price…</p>}

          {activePricing && (
            <section className="eh-pricing" aria-label="Price breakdown">
              <h3>Price breakdown</h3>
              {activePricing.items.map((item) => (
                <div key={item.course} className="eh-pricing-row">
                  <span>
                    <strong>{item.code}</strong> · {item.hours} hours ·{' '}
                    <span className={item.kind === 'repeated' ? 'eh-kind-repeated' : 'eh-kind-new'}>
                      {item.kind === 'repeated' ? 'Repeated' : 'New'}
                    </span>
                  </span>
                  <span>
                    {item.hours} × {formatExtraHoursCost(item.unitPrice)} = <strong>{formatExtraHoursCost(item.subtotal)}</strong>
                  </span>
                </div>
              ))}
              <div className="eh-pricing-total">
                <span>Total: {activePricing.totalHours} hours</span>
                <span>{formatExtraHoursCost(activePricing.totalAmount)}</span>
              </div>
              <p className={`eh-pricing-limit${overLimit ? ' is-over' : ''}`}>
                Semester total after this request: <strong>{totalWithRequest} of {maxAllowed} hours</strong>.
              </p>
            </section>
          )}

          <div className="modal-actions">
            <button type="button" className="btn-ghost" onClick={onClose} disabled={submitLoading}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={submitLoading}>
              {submitLoading ? 'Submitting…' : 'Submit request'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
