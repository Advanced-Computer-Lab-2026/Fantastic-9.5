import { initials } from '../utils/initials.js';

const roleLabels = {
  admin: 'Administrator', coordinator: 'Coordinator', advisor: 'Advisor', student: 'Student',
};

// #4 the signed-in user's own profile: who they are first (identity header), then for students
// academic facts as stat tiles, their schedule status (its main action) and, for advising
// students only, their advisor (#15).
export function ProfileDetails({ profile }) {
  const student = profile.student;
  const probation = student?.academicStanding && student.academicStanding !== 'good';
  const stats = student ? [
    ['Current semester', student.currentSemester ? `Semester ${student.currentSemester}` : null],
    ['Major', student.major],
    ['Academic standing', student.academicStanding
      ? <span className={`badge ${probation ? 'badge-coral' : 'badge-mint'}`}>{probation ? 'Probation' : 'Good'}</span>
      : null],
    ['Student type', student.studentType === 'advising' ? 'Advising Student' : 'Normal Student'],
  ] : null;
  const advisor = student?.assignedAdvisor;

  return (
    <>
      <section className="card profile-identity" aria-labelledby="profile-name">
        <span className="profile-avatar" aria-hidden="true">{initials(profile.fullName)}</span>
        <div className="profile-identity-text">
          <h2 id="profile-name" className="profile-name">{profile.fullName ?? 'Not recorded'}</h2>
          <dl className="profile-meta">
            {profile.role !== 'student' && (
              <div><dt>Role</dt><dd><span className="badge badge-cloud">{roleLabels[profile.role] || profile.role}</span></dd></div>
            )}
            <div><dt>GUC email</dt><dd>{profile.email ?? 'Not recorded'}</dd></div>
            {student && <div><dt>Student ID</dt><dd>{student.studentId ?? 'Not recorded'}</dd></div>}
          </dl>
        </div>
      </section>

      {stats && (
        <section aria-labelledby="profile-academic-heading" className="profile-section">
          <h2 id="profile-academic-heading">Academic information</h2>
          <dl className="profile-stats">
            {stats.map(([label, value]) => (
              <div key={label} className="profile-stat">
                <dt>{label}</dt>
                <dd>{value ?? 'Not recorded'}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {student && (
        <section className="card profile-schedule" aria-labelledby="profile-scheduling-heading">
          <div className="profile-schedule-heading">
            <div>
              <h2 id="profile-scheduling-heading">My schedule</h2>
              {student.term && (
                <p className="text-muted">{student.term.season} {student.term.academicYear}</p>
              )}
              <dl className="profile-schedule-status">
                <dt className="visually-hidden">Schedule status</dt>
                <dd>{student.scheduleStatus ?? (student.term ? 'Schedule status unavailable' : 'No academic term configured')}</dd>
              </dl>
            </div>
            <a className="btn-primary" href="#schedule">View schedule</a>
          </div>
        </section>
      )}

      {student?.studentType === 'advising' && (
        <section className="card profile-advisor" aria-labelledby="profile-advising-heading">
          <h2 id="profile-advising-heading" className="profile-advisor-heading">Assigned advisor</h2>
          {advisor?.fullName ? (
            <div className="profile-advisor-body">
              <span className="profile-avatar profile-avatar-sm" aria-hidden="true">{initials(advisor.fullName)}</span>
              <div>
                <p className="profile-advisor-name">{advisor.fullName}</p>
                {advisor.email && <a className="profile-advisor-email" href={`mailto:${advisor.email}`}>{advisor.email}</a>}
              </div>
            </div>
          ) : <p className="text-muted">No advisor assigned yet</p>}
        </section>
      )}

      {profile.role === 'student' && !student && (
        <p className="card profile-empty" role="status">
          Your academic profile is not available yet. Contact an administrator to complete your record.
        </p>
      )}
    </>
  );
}
