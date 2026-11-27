import {
  decisionBadges, decisionLabels, formatExtraHoursCost, formatExtraHoursDate, settlementOptionLabels, settlementStatusBadge,
} from '../utils/extraHoursRequestFormat.js';
import { capitalize } from '../utils/scheduleFormat.js';

function Field({ label, children }) {
  return <div className="form-group"><dt className="data-label">{label}</dt><dd>{children}</dd></div>;
}

export function ExtraHoursRequestDetails({ request }) {
  const { eligibility, student, term } = request;
  const graduating = eligibility?.graduatingWithinYear;
  return <article className="card" aria-labelledby="extra-hours-request-student">
    <span className="record-eyebrow">Extra-hours request</span>
    <h2 id="extra-hours-request-student" className="record-title">{student.fullName}{student.studentId && ` · ${student.studentId}`}</h2>
    <dl className="form-grid">
      <Field label="Requesting Advisor">{request.advisor}
        {request.advisorEmail && <><br /><span className="text-muted">{request.advisorEmail}</span></>}
      </Field>
      <Field label="Academic term">{term ? `${capitalize(term.season)} ${term.academicYear}` : 'Unavailable'}</Field>
      <Field label="Submitted (Cairo)">{formatExtraHoursDate(request.submittedAt)}</Field>
      <Field label="Coordinator decision"><span className={`badge ${decisionBadges[request.decision] ?? 'badge-cloud'}`}>{decisionLabels[request.decision]}</span>
        {request.decidedAt && <><br /><span className="text-muted">
          {[request.decidedBy, formatExtraHoursDate(request.decidedAt)].filter(Boolean).join(' · ')}
        </span></>}
      </Field>
      {request.decisionNote && <Field label="Response note">{request.decisionNote}</Field>}
      <Field label="Settlement option">{settlementOptionLabels[request.settlementOption ?? 'unchosen']}</Field>
      <Field label="Settlement status">{request.settlementStatus
        ? <span className={`badge ${settlementStatusBadge(request.settlementStatus)}`}>{request.settlementStatus}</span>
        : 'Not applicable'}</Field>
    </dl>
    <h3>Eligibility at submission</h3>
    <dl className="form-grid">
      <Field label="Standard credit-hour allowance">{eligibility?.allowanceHours != null
        ? `${eligibility.allowanceHours} h` : 'Unavailable'}</Field>
      <Field label="Graduating within one year">{graduating == null ? 'Unavailable' : graduating ? 'Yes' : 'No'}</Field>
    </dl>
    <h3>Requested courses and cost</h3>
    <div className="data-table-wrap">
      <table className="data-table" aria-label="Requested courses and itemized costs">
        <thead><tr>
          <th scope="col">Course</th><th scope="col">Type</th><th scope="col" className="cell-num">Hours</th>
          <th scope="col" className="cell-num">Price per hour</th><th scope="col" className="cell-num">Subtotal</th>
        </tr></thead>
        <tbody>{request.items.map((course, index) => <tr key={course.courseId ?? index}>
          <td data-label="Course"><strong>{course.code}</strong> · {course.name}</td>
          <td data-label="Type">{capitalize(course.kind)}</td>
          <td data-label="Hours" className="cell-num">{course.hours}</td>
          <td data-label="Price per hour" className="cell-num">{formatExtraHoursCost(course.unitPrice)}</td>
          <td data-label="Subtotal" className="cell-num">{formatExtraHoursCost(course.subtotal)}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <p><strong>Total</strong> · {request.totalHours} h · {formatExtraHoursCost(request.totalAmount)}</p>
  </article>;
}
