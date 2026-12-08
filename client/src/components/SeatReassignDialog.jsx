import { useState } from 'react';
import { Modal } from './Modal.jsx';
import { Select } from './Select.jsx';
import { Icon } from './Icon.jsx';
import { FieldError } from './FieldError.jsx';
import { ConfirmDialog } from './ConfirmDialog.jsx';
import { useConfirm } from '../hooks/useConfirm.js';
import { useSeatMove } from '../hooks/useSeatMove.js';
import { invalidProps } from '../utils/fieldErrors.js';
import { groupLabel, meetingLine, movableStudents, ordinal, seatCount } from '../utils/waitlistFormat.js';

const REASON_MIN = 10;
const REASON_MAX = 500;

const idLine = (person) => person.studentId ?? 'No student ID';

// What freeing this student's seat would do, in a few words.
function outcomeLabel(student) {
  if (student.option.kind === 'move') return `Can move to ${student.option.targets.map((item) => groupLabel(item.type, item.groupNumber)).join(', ')}`;
  return 'Removal from the course only';
}

function Person({ person, children }) {
  return <div className="seat-person">
    <Icon name="user" size={22} />
    <span className="seat-person-text"><strong>{person.fullName}</strong> <span className="text-muted">· {idLine(person)}</span>
      {children && <small>{children}</small>}</span>
  </div>;
}

function ReassignForm({ roster, initialStudent, saving, error, submit, onClose, onDone }) {
  const { course, group, beneficiary, skippedPriority } = roster;
  const { confirm, dialogProps } = useConfirm();
  const candidates = movableStudents(roster);
  const fixed = roster.students.filter((student) => student.option.kind === 'none');
  const [studentId, setStudentId] = useState(candidates.some((item) => item.userId === initialStudent) ? initialStudent : candidates[0]?.userId ?? '');
  const [target, setTarget] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState({});
  const chosen = candidates.find((student) => student.userId === studentId) ?? null;
  const removing = chosen?.option.kind === 'remove';
  const targetGroup = chosen?.option.targets.find((item) => item.slotId === target) ?? chosen?.option.targets[0] ?? null;
  const here = groupLabel(group.type, group.groupNumber);
  const there = targetGroup ? groupLabel(targetGroup.type, targetGroup.groupNumber) : '';

  async function onSubmit(event) {
    event.preventDefault();
    const next = {};
    if (!chosen) next.student = 'Choose the student to move.';
    if (reason.trim().length < REASON_MIN) next.reason = `Write at least ${REASON_MIN} characters. Both students and their Advisors read it.`;
    setErrors(next);
    if (next.student) return;
    if (next.reason) { document.getElementById('seat-reason')?.focus(); return; }
    if (removing && !await confirm({ title: `Remove ${chosen.fullName} from ${course.code}?`,
      message: `${chosen.fullName} loses ${course.code} this term and is told why. ${beneficiary.fullName} takes the seat in ${here}.`,
      confirmLabel: 'Remove and give seat', cancelLabel: 'Keep student', destructive: true })) return;
    const ok = await submit({ offering: course.offeringId, fromSlot: group.slotId, student: chosen.userId,
      action: removing ? 'removed' : 'moved', toSlot: removing ? null : targetGroup.slotId, beneficiaryEntry: beneficiary.entryId, reason: reason.trim() });
    if (ok) {
      onDone(removing
        ? `${chosen.fullName} was removed from ${course.code} and ${beneficiary.fullName} took the seat in ${here}. Both were notified.`
        : `${chosen.fullName} moved to ${there} and ${beneficiary.fullName} took the seat in ${here}. Both were notified.`);
    }
  }

  return <form className="seat-review" noValidate onSubmit={onSubmit}>
    <div className="seat-review-field">
      <label className="form-label" id="seat-student-label">Student to move</label>
      {candidates.length === 0
        ? <p className="alert-error" role="alert">No student in {here} can be moved. Normal students and students who need the course to graduate are never moved.</p>
        : <>
          <Select value={studentId} disabled={saving} aria-labelledby="seat-student-label" invalid={Boolean(errors.student)}
            onChange={(value) => { setStudentId(value); setTarget(''); setErrors((current) => ({ ...current, student: undefined })); }}
            options={candidates.map((student) => ({ value: student.userId, label: `${student.fullName} · ${idLine(student)}`, description: outcomeLabel(student) }))} />
          {chosen && <Person person={chosen}>Current: {here}</Person>}
        </>}
      <FieldError id="seat-student-error">{errors.student}</FieldError>
      {fixed.length > 0 && <details className="seat-more">
        <summary>{fixed.length} student{fixed.length > 1 ? 's' : ''} can't be moved</summary>
        <ul>{fixed.map((student) => <li key={student.userId}><strong>{student.fullName}</strong>: {student.option.reason}</li>)}</ul>
      </details>}
    </div>

    {chosen && !removing && <div className="seat-review-field">
      <label className="form-label" id="seat-target-label">Move to</label>
      <Select value={targetGroup?.slotId ?? ''} disabled={saving} aria-labelledby="seat-target-label" onChange={setTarget}
        options={chosen.option.targets.map((item) => ({ value: item.slotId, label: groupLabel(item.type, item.groupNumber), description: meetingLine(item) }))} />
      <span className="form-hint">{meetingLine(targetGroup)}</span>
      <span className="seat-checks">
        <span className="badge badge-mint badge-with-icon"><Icon name="users" size={14} />{seatCount(targetGroup.remainingCapacity)} available</span>
        <span className="badge badge-mint badge-with-icon"><Icon name="check" size={14} />No timetable clash</span>
      </span>
    </div>}

    {removing && <div className="seat-removal" role="note">
      <span className="badge badge-coral badge-with-icon"><Icon name="alert" size={14} />Course removal</span>
      <p>No other {group.type} group of {course.code} has a free seat that fits {chosen.fullName}. Freeing this seat removes them from the course.</p>
    </div>}
    {chosen?.option.unavailable.length > 0 && <details className="seat-more">
      <summary>{chosen.option.unavailable.length} other group{chosen.option.unavailable.length > 1 ? 's' : ''} not possible</summary>
      <ul>{chosen.option.unavailable.map((item) => <li key={item.groupNumber}>{groupLabel(group.type, item.groupNumber)}: {item.reason}</li>)}</ul>
    </details>}

    <div className="seat-review-field">
      <span className="form-label">Seat goes to</span>
      <div className="seat-person">
        <Icon name="user" size={22} />
        <span className="seat-person-text"><strong>{beneficiary.fullName}</strong> <span className="text-muted">· {idLine(beneficiary)} · {ordinal(beneficiary.position)} in line</span></span>
        <span className="badge badge-butter badge-with-icon"><Icon name="graduation" size={14} />Graduation priority</span>
      </div>
      {skippedPriority.length > 0 && <details className="seat-more">
        <summary>{skippedPriority.length} priority student{skippedPriority.length > 1 ? 's' : ''} ahead can't take this seat</summary>
        <ul>{skippedPriority.map((item) => <li key={item.entryId}><strong>{item.fullName}</strong>: {item.message}</li>)}</ul>
      </details>}
    </div>

    <div className="seat-review-field">
      <label className="form-label" htmlFor="seat-reason">Reason <span className="required-mark" aria-hidden="true">*</span></label>
      <textarea id="seat-reason" className="form-input" rows={3} maxLength={REASON_MAX} value={reason} disabled={saving} required
        onChange={(event) => setReason(event.target.value)} {...invalidProps('seat-reason-error', errors.reason)} />
      <span className="form-hint">Shown to both students and their Advisors · {reason.trim().length}/{REASON_MAX}</span>
      <FieldError id="seat-reason-error">{errors.reason}</FieldError>
    </div>

    {chosen && <div className={`seat-impact${removing ? ' is-removal' : ''}`} aria-live="polite">
      <Icon name={removing ? 'alert' : 'check'} size={20} />
      <span><strong>Impact</strong>
        <span>{removing ? `${chosen.fullName} leaves ${course.code}.` : `${chosen.fullName} moves to ${there}.`}
          {' '}{beneficiary.fullName} joins {here}. Both students are notified.</span></span>
    </div>}
    {error && <p className="alert-error" role="alert">{error}</p>}
    <div className="modal-actions">
      <button type="button" className="btn-ghost" disabled={saving} onClick={onClose}>Cancel</button>
      <button type="submit" className={removing ? 'btn-danger-solid' : 'btn-primary'} disabled={saving || !chosen}>
        {saving ? 'Saving…' : removing ? 'Remove and give seat' : 'Confirm reassignment'}</button>
    </div>
    <ConfirmDialog {...dialogProps} />
  </form>;
}

// Coordinator review for a full group with a graduation-priority student next: pick who moves, where,
// and why. The server re-checks every rule when it is confirmed.
export function SeatReassignDialog({ open, roster, initialStudent, onClose, onDone }) {
  const { saving, error, submit } = useSeatMove(`${roster.course.offeringId}:${roster.group.slotId}`);
  return <Modal open={open} title="Review seat reassignment" onClose={onClose} busy={saving}>
    {roster.beneficiary && <ReassignForm roster={roster} initialStudent={initialStudent} saving={saving} error={error}
      submit={submit} onClose={onClose} onDone={onDone} />}
  </Modal>;
}
