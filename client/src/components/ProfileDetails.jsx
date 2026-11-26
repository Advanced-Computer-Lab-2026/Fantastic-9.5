const roleLabels = {
  admin: 'Administrator', coordinator: 'Coordinator', advisor: 'Advisor', student: 'Student',
};

function Fields({ fields }) {
  return (
    <dl className="profile-fields">
      {fields.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value ?? 'Not recorded'}</dd>
        </div>
      ))}
    </dl>
  );
}

// #4 the signed-in user's own profile as separate groups: schedule status first (its main action),
// then personal identity, academic information and, for advising students only, their advisor (#15).
export function ProfileDetails({ profile }) {
  const student = profile.student;
  const personal = [
    ['Full name', profile.fullName],
    ['GUC email', profile.email],
    ['Role', roleLabels[profile.role] || profile.role],
  ];
  if (student) personal.push(['Student ID', student.studentId]);
  const academic = student ? [
    ['Student type', student.studentType === 'advising' ? 'Advising Student' : 'Normal Student'],
    ['Major', student.major],
    ['Current semester', student.currentSemester ? `Semester ${student.currentSemester}` : null],
    ['Academic standing', student.academicStanding === 'good' ? 'Good' : 'Probation'],
  ] : null;

  return (
    <>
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

      <section className="card profile-card" aria-labelledby="profile-information-heading">
        <h2 id="profile-information-heading">Profile information</h2>
        <section className="profile-group" aria-labelledby="profile-personal-heading">
          <h3 id="profile-personal-heading">Personal information</h3>
          <Fields fields={personal} />
        </section>
        {academic && (
          <section className="profile-group" aria-labelledby="profile-academic-heading">
            <h3 id="profile-academic-heading">Academic information</h3>
            <Fields fields={academic} />
          </section>
        )}
        {student?.studentType === 'advising' && (
          <section className="profile-group" aria-labelledby="profile-advising-heading">
            <h3 id="profile-advising-heading">Advising</h3>
            <dl className="profile-fields">
              <div>
                <dt>Assigned advisor</dt>
                <dd>
                  {student.assignedAdvisor?.fullName ?? 'No advisor assigned yet'}
                  {student.assignedAdvisor?.email && (
                    <a className="profile-advisor-email" href={`mailto:${student.assignedAdvisor.email}`}>{student.assignedAdvisor.email}</a>
                  )}
                </dd>
              </div>
            </dl>
          </section>
        )}
        {profile.role === 'student' && !student && (
          <p className="profile-empty" role="status">
            Your academic profile is not available yet. Contact an administrator to complete your record.
          </p>
        )}
      </section>
    </>
  );
}
