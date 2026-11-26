import { useState } from 'react';
import { CourseTypeBadge } from './CourseTypeBadge.jsx';
import { IconButton } from './IconButton.jsx';
import { BackLink } from './BackLink.jsx';
import { EmptyState } from './EmptyState.jsx';
import { OfferingEditForm } from './OfferingEditForm.jsx';
import { capitalize, timeLabel } from '../utils/scheduleFormat.js';

function SummaryItem({ label, value }) {
  return <div className="summary-item"><dt className="form-label">{label}</dt><dd>{value}</dd></div>;
}

// One offering with all of its lecture, tutorial and lab groups, plus publish / edit / delete actions.
// Publishing is the primary action while unpublished; once published it steps back to secondary.
export function OfferingDetails({ offering, onPublication, onSave, onDeleteSlot, onDelete, onClose }) {
  const [editing, setEditing] = useState(false);

  if (!offering) {
    return (
      <section className="offering-detail offering-detail-empty">
        <EmptyState title="Select an offering">
          Choose a course from the list to inspect its groups and capacity, publish it or edit it.
        </EmptyState>
      </section>
    );
  }

  const seated = offering.slots.reduce((total, slot) => total + slot.assignedCount, 0);

  return (
    <section className="card offering-detail" aria-labelledby="offering-detail-title">
      <BackLink label="offerings" className="offering-close" onClick={onClose} />
      <div className="offering-detail-header">
        <div>
          <span className="record-eyebrow">Course offering</span>
          <div className="offering-detail-title">
            <h2 id="offering-detail-title" className="record-title">{offering.course.code}</h2>
            <span className={`badge ${offering.isPublished ? 'badge-mint' : 'badge-butter'}`}>
              {offering.isPublished ? 'published' : 'unpublished'}
            </span>
          </div>
          <p className="text-muted">{offering.course.name}</p>
        </div>
        <div className="offering-actions">
          <IconButton icon="edit" label={`Edit ${offering.course.code} offering`} onClick={() => setEditing(true)} />
          <button className={offering.isPublished ? 'btn-ghost' : 'btn-primary'} type="button"
            onClick={() => onPublication(offering, !offering.isPublished)}>
            {offering.isPublished ? 'Unpublish offering' : 'Publish offering'}
          </button>
          <button className="btn-danger" type="button" onClick={() => onDelete(offering)}>Delete offering</button>
        </div>
      </div>

      {!offering.isPublished && <p className="form-hint">This offering is unavailable for scheduling until published.</p>}

      <dl className="summary-grid">
        <SummaryItem label="Academic year" value={offering.term.academicYear} />
        <SummaryItem label="Term" value={capitalize(offering.term.season)} />
        <SummaryItem label="Credit hours" value={offering.course.creditHours} />
        <SummaryItem label="Type" value={<CourseTypeBadge type={offering.course.type} />} />
        <SummaryItem label="Eligible groups" value={offering.eligibleGroups.map((group) => `${group.major} sem ${group.semester}`).join(', ') || 'None'} />
        <SummaryItem label="Instructor(s)" value={offering.instructors.join(', ') || 'Unassigned'} />
        <SummaryItem label="Assigned seats across groups" value={String(seated)} />
      </dl>

      {editing && <OfferingEditForm offering={offering} onSave={onSave} onCancel={() => setEditing(false)} />}

      <div className="offering-slots-heading">
        <h3>Assigned groups</h3>
        <span className="text-muted">{offering.slots.length} {offering.slots.length === 1 ? 'group' : 'groups'}</span>
      </div>
      <div className="data-table-wrap">
        <table className="data-table">
          <thead><tr><th>Type</th><th>Group</th><th>Meetings and rooms</th><th className="cell-num">Seats</th><th><span className="visually-hidden">Actions</span></th></tr></thead>
          <tbody>
            {offering.slots.map((slot) => (
              <tr key={slot._id}>
                <td data-label="Type"><span className="badge badge-cloud">{slot.type}</span></td>
                <td data-label="Group">G{slot.groupNumber}</td>
                <td data-label="Meetings and rooms">{slot.sessions.map((item) => (
                  <div key={`${item.day}-${item.startMinute}-${item.room}`}>
                    {capitalize(item.day)} {timeLabel(item.startMinute)}–{timeLabel(item.endMinute)} · {item.room}
                  </div>
                ))}</td>
                <td data-label="Seats" className="cell-num"><strong>{slot.remainingCapacity}</strong> left · {slot.assignedCount} of {slot.capacity} taken</td>
                <td className="row-actions">
                  <IconButton icon="edit" label={`Edit ${slot.type} group ${slot.groupNumber}`} size="sm" onClick={() => setEditing(true)} />
                  <button className="btn-danger btn-sm" type="button" onClick={() => onDeleteSlot(offering, slot)}
                    aria-label={`Delete ${slot.type} group ${slot.groupNumber}`}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
