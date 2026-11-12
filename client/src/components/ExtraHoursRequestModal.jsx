import { useState, useEffect } from 'react';
import * as extraHoursApi from '../api/extraHoursApi.js';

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

  // Fetch pricing preview when selected courses change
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

  if (!isOpen) return null;

  const handleToggleCourse = (courseId) => {
    setError('');
    setSelectedCourseIds((prev) => {
      const next = prev.includes(courseId)
        ? prev.filter((id) => id !== courseId)
        : [...prev, courseId];
      if (!next.length) setPricingPreview(null);
      else setPreviewLoading(true);
      return next;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedCourseIds.length) {
      setError('Select at least one course to request extra hours.');
      return;
    }

    try {
      setSubmitLoading(true);
      setError('');
      await extraHoursApi.requestExtraHoursApi(studentId, {
        courseIds: selectedCourseIds,
      });
      onRequestSubmitted?.();
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to submit extra credit hours request.');
    } finally {
      setSubmitLoading(false);
    }
  };

  const isProbation = eligibility?.isProbation;
  const maxAllowed = eligibility?.maxAllowedTotalHours ?? 34;
  const currentHours = eligibility?.currentScheduleHours ?? 0;
  const activePricing = selectedCourseIds.length ? pricingPreview : null;
  const totalWithRequest = currentHours + (activePricing?.totalHours ?? 0);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <span className="badge badge-butter">Sprint 2 · #83</span>
            <h2 style={{ marginTop: '4px' }}>Request Extra Credit Hours</h2>
          </div>
          <button type="button" className="btn-ghost btn-sm" onClick={onClose}>✕</button>
        </div>

        {error && <div className="alert-error" style={{ margin: '16px 0' }}>{error}</div>}

        {isProbation ? (
          <div className="alert-error" style={{ margin: '16px 0' }}>
            <strong>Probation Restriction:</strong> Students on academic probation cannot receive extra credit hours.
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="eligibility-banner card-blush" style={{ padding: '12px 16px', borderRadius: 'var(--radius-input)', margin: '16px 0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                <span>Standard Allowance: <strong>{eligibility?.standardHours ?? 18} hrs</strong></span>
                <span>Current Schedule: <strong>{currentHours} hrs</strong></span>
                <span>Max Capacity: <strong>{maxAllowed} hrs</strong></span>
              </div>
              <p style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '6px' }}>
                {eligibility?.isGraduatingWithinYear
                  ? 'Student is in final year: can add up to 34 total hours.'
                  : 'Student not graduating within 1 year: may add at most 3 hours above standard allowance.'}
              </p>
            </div>

            <fieldset className="form-section">
              <legend>Select Courses for Extra Hours</legend>
              <div className="course-picker-list" style={{ maxHeight: '200px', overflowY: 'auto', border: '1px solid var(--line)', borderRadius: 'var(--radius-input)', padding: '8px' }}>
                {availableCourses.length === 0 ? (
                  <p style={{ fontSize: '13px', color: 'var(--muted)', padding: '12px' }}>
                    No additional candidate courses found.
                  </p>
                ) : (
                  availableCourses.map((c) => {
                    const id = c.courseId ?? c._id;
                    const checked = selectedCourseIds.includes(id);
                    return (
                      <label key={id} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '6px 8px', borderBottom: '1px solid var(--line)', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleCourse(id)}
                        />
                        <span style={{ fontWeight: 600 }}>{c.code}</span>
                        <span style={{ flex: 1, fontSize: '14px', color: 'var(--ink)' }}>{c.name}</span>
                        <span className="badge badge-cream">{c.creditHours} hrs</span>
                      </label>
                    );
                  })
                )}
              </div>
            </fieldset>

            {previewLoading && <p style={{ fontSize: '13px', color: 'var(--muted)', margin: '12px 0' }}>Calculating itemized pricing...</p>}

            {activePricing && (
              <div className="pricing-breakdown card" style={{ padding: '16px', margin: '16px 0' }}>
                <h4 style={{ marginBottom: '8px', fontSize: '14px', textTransform: 'uppercase', letterSpacing: '.04em' }}>Itemized Cost Breakdown</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '13px' }}>
                  {activePricing.items.map((item) => (
                    <div key={item.course} style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px dashed var(--line)', paddingBottom: '4px' }}>
                      <span>
                        <strong>{item.code}</strong> ({item.hours} hrs · <span style={{ color: item.kind === 'repeated' ? 'var(--coral)' : 'var(--sage)' }}>{item.kind}</span>)
                      </span>
                      <span>
                        {item.hours} × {item.unitPrice / 100} EGP = <strong>{item.subtotal / 100} EGP</strong>
                      </span>
                    </div>
                  ))}
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: '15px', paddingTop: '6px' }}>
                    <span>Total Requested: {activePricing.totalHours} hrs</span>
                    <span style={{ color: 'var(--ink)' }}>{activePricing.totalAmount / 100} EGP</span>
                  </div>
                  <div style={{ fontSize: '12px', color: totalWithRequest > maxAllowed ? 'var(--coral)' : 'var(--muted)', marginTop: '4px' }}>
                    Resulting semester total: <strong>{totalWithRequest} hrs</strong> / {maxAllowed} allowed.
                  </div>
                </div>
              </div>
            )}

            <div className="modal-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '20px' }}>
              <button type="button" className="btn-ghost" onClick={onClose} disabled={submitLoading}>
                Cancel
              </button>
              <button
                type="submit"
                className="btn-primary"
                disabled={submitLoading || selectedCourseIds.length === 0 || totalWithRequest > maxAllowed}
              >
                {submitLoading ? 'Submitting...' : 'Submit Extra Hours Request'}
              </button>
            </div>
          </form>
        )}
      </div>

      <style>{`
        .modal-backdrop {
          position: fixed;
          inset: 0;
          background: rgba(43, 33, 48, 0.4);
          backdrop-filter: blur(2px);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 1100;
          padding: 16px;
        }
        .modal-card {
          background: var(--paper);
          border-radius: var(--radius-card);
          box-shadow: var(--shadow-deep);
          border: 1px solid var(--line);
          width: 100%;
          max-width: 580px;
          padding: 24px;
        }
        .modal-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          border-bottom: 1px solid var(--line);
          padding-bottom: 16px;
        }
      `}</style>
    </div>
  );
}
