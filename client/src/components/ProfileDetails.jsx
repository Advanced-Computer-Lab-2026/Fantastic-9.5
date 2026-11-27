import { Icon } from './Icon.jsx';
import { initials } from '../utils/initials.js';

const ROLE_LABELS = { admin: 'Administrator', coordinator: 'Coordinator', advisor: 'Advisor', student: 'Student' };

// Done is green, waiting on someone is yellow, not started yet is grey.
function statusBadge(status) {
  if (/processed|assigned|completed/i.test(status)) return 'badge-mint';
  if (/pending|ready|awaiting|open|deferred|review|reopened/i.test(status)) return 'badge-butter';
  return 'badge-cloud';
}

function Facts({ items, className = '' }) {
  return (
    <dl className={`profile-facts ${className}`.trim()}>
      {items.map(([label, value]) => (
        <div key={label}><dt>{label}</dt><dd>{value ?? 'Not recorded'}</dd></div>
      ))}
    </dl>
  );
}

function CardHeading({ id, icon, children }) {
  return <h2 id={id} className="profile-card-heading"><Icon name={icon} size={18} />{children}</h2>;
}

// #4 the signed-in user's own profile: who they are (identity card, with a probation badge beside
// the name), then for students their academic information and schedule side by side and, for
// advising students only, their advisor (#15).
export function ProfileDetails({ profile }) {
  const student = profile.student;
  const probation = Boolean(student?.academicStanding) && student.academicStanding !== 'good';
  const advisor = student?.assignedAdvisor;
  const status = student?.scheduleStatus;

  return (
    <div className="profile-layout">
      <section className="card profile-identity" aria-labelledby="profile-name">
        <span className="profile-avatar" aria-hidden="true">{initials(profile.fullName)}</span>
        <div className="profile-identity-text">
          <div className="profile-name-row">
            <h2 id="profile-name" className="profile-name">{profile.fullName ?? 'Not recorded'}</h2>
            {probation && <span className="badge badge-coral profile-standing"><Icon name="alert" size={14} />Probation</span>}
          </div>
          <Facts className="profile-meta" items={[
            ['Role', ROLE_LABELS[profile.role] ?? profile.role],
            ['GUC email', profile.email],
            ...(student ? [['Student ID', student.studentId]] : []),
          ]} />
        </div>
      </section>

      {student && (
        <div className="profile-row">
          <section className="card profile-card" aria-labelledby="profile-academic-heading">
            <CardHeading id="profile-academic-heading" icon="graduation">Academic information</CardHeading>
            <Facts className="profile-facts-grid" items={[
              ['Major', student.major],
              ['Current semester', student.currentSemester ? `Semester ${student.currentSemester}` : null],
              ['Student type', student.studentType === 'advising' ? 'Advising Student' : 'Normal Student'],
              ['Academic standing', student.academicStanding ? (probation ? 'Probation' : 'Good') : null],
            ]} />
          </section>

          <section className="card profile-card" aria-labelledby="profile-scheduling-heading">
            <CardHeading id="profile-scheduling-heading" icon="calendar">My schedule</CardHeading>
            <Facts className="profile-facts-grid" items={[
              ['Term', student.term ? `${student.term.season} ${student.term.academicYear}` : 'No academic term configured'],
              ['Schedule status', status
                ? <span className={`badge ${statusBadge(status)}`}>{status}</span>
                : (student.term ? 'Unavailable' : '—')],
            ]} />
            <a className="btn-primary profile-schedule-link" href="#schedule">View schedule</a>
          </section>
        </div>
      )}

      {student?.studentType === 'advising' && (
        <section className="card profile-card" aria-labelledby="profile-advising-heading">
          <CardHeading id="profile-advising-heading" icon="user">Assigned advisor</CardHeading>
          {advisor?.fullName ? (
            <div className="profile-advisor-body">
              <span className="profile-avatar profile-avatar-sm" aria-hidden="true">{initials(advisor.fullName)}</span>
              <Facts className="profile-advisor-facts" items={[
                ['Name', advisor.fullName],
                ['GUC email', advisor.email
                  ? <a className="profile-advisor-email" href={`mailto:${advisor.email}`}>{advisor.email}</a> : null],
              ]} />
            </div>
          ) : <p className="text-muted">No advisor assigned yet</p>}
        </section>
      )}

      {profile.role === 'student' && !student && (
        <p className="card profile-empty" role="status">
          Your academic profile is not available yet. Contact an administrator to complete your record.
        </p>
      )}
    </div>
  );
}
