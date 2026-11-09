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
    <section className="card profile-card">
      <div role="group" aria-labelledby="profile-information-heading">
        <h2 id="profile-information-heading">Personal information</h2>
        <dl className="profile-fields">
          {fields.map(([label, value]) => (
            <div key={label}>
              <dt className="form-label">{label}</dt>
              <dd>{value ?? 'Not recorded'}</dd>
            </div>
          ))}
        </dl>
        {profile.role === 'student' && !student && (
          <p className="profile-empty" role="status">
            Your academic profile is not available yet. Contact an administrator to complete your record.
          </p>
        )}
      </div>
      {student && (
        <div className="profile-section" role="group" aria-labelledby="profile-scheduling-heading">
          <h2 id="profile-scheduling-heading">Scheduling information</h2>
          <dl className="profile-fields">
            {student.studentType === 'advising' && (
              <>
                <div>
                  <dt className="form-label">Assigned advisor</dt>
                  <dd>{student.assignedAdvisor?.fullName ?? 'No advisor assigned yet'}</dd>
                </div>
                {student.assignedAdvisor && (
                  <div>
                    <dt className="form-label">Advisor email</dt>
                    <dd>{student.assignedAdvisor.email}</dd>
                  </div>
                )}
              </>
            )}
            <div>
              <dt className="form-label">Academic term</dt>
              <dd>{student.term ? `${student.term.season} ${student.term.academicYear}` : 'No academic term configured'}</dd>
            </div>
            <div>
              <dt className="form-label">Schedule status</dt>
              <dd><span className="badge badge-cloud">{student.scheduleStatus ?? 'Unavailable until a term is configured'}</span></dd>
            </div>
          </dl>
        </div>
      )}
    </section>
  );
}
