const roleLabels = {
  admin: 'Administrator', coordinator: 'Coordinator', advisor: 'Advisor', student: 'Student',
};

export function ProfileDetails({ profile }) {
  const student = profile.student;
  const fields = [
    ['Full name', profile.fullName],
    ['GUC email', profile.email],
    ['Role', roleLabels[profile.role] || profile.role],
  ];
  if (student) {
    fields.push(
      ['Student ID', student.studentId],
      ['Student type', student.studentType === 'advising' ? 'Advising Student' : 'Normal Student'],
      ['Major', student.major],
      ['Current semester', student.currentSemester],
      ['Academic standing', student.academicStanding === 'good' ? 'Good' : 'Probation'],
    );
  }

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
          {student.studentType === 'advising' && (
            <dl className="profile-schedule-advisor">
              <div>
                <dt>Assigned advisor</dt>
                <dd>{student.assignedAdvisor?.fullName ?? 'No advisor assigned yet'}</dd>
              </div>
              {student.assignedAdvisor?.email && (
                <div>
                  <dt className="visually-hidden">Advisor email</dt>
                  <dd><a href={`mailto:${student.assignedAdvisor.email}`}>{student.assignedAdvisor.email}</a></dd>
                </div>
              )}
            </dl>
          )}
        </section>
      )}

      <section className="card profile-card" aria-labelledby="profile-information-heading">
        <h2 id="profile-information-heading">Personal information</h2>
        <dl className="profile-fields">
          {fields.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value ?? 'Not recorded'}</dd>
            </div>
          ))}
        </dl>
        {profile.role === 'student' && !student && (
          <p className="profile-empty" role="status">
            Your academic profile is not available yet. Contact an administrator to complete your record.
          </p>
        )}
      </section>
    </>
  );
}
