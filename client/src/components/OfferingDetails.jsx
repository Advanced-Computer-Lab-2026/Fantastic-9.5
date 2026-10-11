import { useState } from 'react';
import { OfferingEditForm } from './OfferingEditForm.jsx';
import { capitalize, timeLabel } from '../utils/scheduleFormat.js';

function SummaryItem({ label, value }) {
  return <div className="summary-item"><span>{label}</span><strong>{value}</strong></div>;
}

// One offering with all of its lecture, tutorial and lab groups, plus publish / edit / delete actions.
export function OfferingDetails({ offering, onPublication, onSave, onDeleteSlot, onDelete }) {
  const [editing, setEditing] = useState(false);

  if (!offering) {
    return (
      <section className="detail-panel">
        <div className="empty-detail"><span className="empty-mark">--</span><h2>Select an offering</h2>
          <p>Choose a course from the list to inspect its groups and capacity.</p></div>
      </section>
    );
  }

  const seated = offering.slots.reduce((total, slot) => total + slot.assignedCount, 0);

  return (
    <section className="detail-panel" aria-labelledby="offering-detail-title">
      <div className="detail-header">
        <div>
          <p className="eyebrow">Offering details</p>
          <h2 id="offering-detail-title">{offering.course.code}</h2>
          <p className="course-title">{offering.course.name}</p>
        </div>
        <div className="detail-actions">
          <span className={`publication large ${offering.isPublished ? 'published' : 'unpublished'}`}>
            {offering.isPublished ? 'published' : 'unpublished'}
          </span>
          <button className="text-button" type="button" onClick={() => onPublication(offering, !offering.isPublished)}>
            {offering.isPublished ? 'Unpublish offering' : 'Publish offering'}
          </button>
          <button className="text-button" type="button" onClick={() => setEditing(true)}>Edit offering</button>
          <button className="danger-button" type="button" onClick={() => onDelete(offering)}>Delete offering</button>
        </div>
      </div>

      <div className="summary-grid">
        <SummaryItem label="Academic year" value={offering.term.academicYear} />
        <SummaryItem label="Term" value={capitalize(offering.term.season)} />
        <SummaryItem label="Credit hours" value={`${offering.course.creditHours} · ${offering.course.type}`} />
        <SummaryItem label="Eligible groups" value={offering.eligibleGroups.map((group) => `${group.major} sem ${group.semester}`).join(', ') || 'None'} />
        <SummaryItem label="Instructor(s)" value={offering.instructors.join(', ') || 'Unassigned'} />
        <SummaryItem label="Assigned students" value={String(seated)} />
      </div>

      {editing && <OfferingEditForm offering={offering} onSave={onSave} onCancel={() => setEditing(false)} />}

      <div className="slot-heading">
        <div><p className="eyebrow">Weekly timetable</p><h3>Assigned groups</h3></div>
        <span>{offering.slots.length} groups</span>
      </div>
      <div className="slot-table-wrap">
        <table>
          <thead><tr><th>Type</th><th>Group</th><th>Meetings</th><th>Room</th><th>Capacity</th><th>Assigned</th><th>Remaining</th><th /></tr></thead>
          <tbody>
            {offering.slots.map((slot) => (
              <tr key={slot._id}>
                <td><span className={`type-mark ${slot.type}`}>{slot.type}</span></td>
                <td>G{slot.groupNumber}</td>
                <td>{slot.sessions.map((item) => `${capitalize(item.day)} ${timeLabel(item.startMinute)}–${timeLabel(item.endMinute)}`).join(' · ')}</td>
                <td>{[...new Set(slot.sessions.map((item) => item.room))].join(', ')}</td>
                <td>{slot.capacity}</td>
                <td>{slot.assignedCount}</td>
                <td className="remaining">{slot.remainingCapacity}</td>
                <td>
                  <button className="row-edit" type="button" onClick={() => setEditing(true)}>Edit</button>
                  <button className="row-delete" type="button" onClick={() => onDeleteSlot(offering, slot)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!offering.isPublished && <div className="warning">This offering is unpublished and cannot be used for scheduling.</div>}
    </section>
  );
}
