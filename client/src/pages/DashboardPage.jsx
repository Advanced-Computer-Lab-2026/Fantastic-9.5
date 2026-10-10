import { useAuth } from "../hooks/useAuth.js";
import { Navbar } from "../components/Navbar.jsx";
import { StudentDirectoryPage } from "./StudentDirectoryPage.jsx";
import { AdvisingStudentDirectoryPage } from "./AdvisingStudentDirectoryPage.jsx";

export function DashboardPage({ onCreateTemplate, onManageTemplates, onAssignGroup, onViewSchedule, onSchedule, onSwapGroups, onPreferences, onWallet, onSelectAdvisingStudent }) {
  const { user } = useAuth();

  if (!user) return null;

  if (['admin', 'coordinator', 'advisor'].includes(user.role)) {
    return <StudentDirectoryPage onCreateTemplate={onCreateTemplate} onManageTemplates={onManageTemplates}
      onAssignGroup={onAssignGroup} onViewSchedule={onViewSchedule} />;
  }

  if (user.role === "advisor") {
    return <AdvisingStudentDirectoryPage onSelectStudent={onSelectAdvisingStudent} />;
  }

  const profile = user.profile;

  const roleLabel =
    {
      admin: "Administrator",
      coordinator: "Coordinator",
      advisor: "Advisor",
      student: "Student",
    }[user.role] || user.role;

  return (
    <div className="dashboard-container">
      <Navbar />

      <main className="dashboard-main">
        <div className="dashboard-header">
          <h1>
            Welcome back, <span className="coral-text">{user.fullName}</span>
          </h1>
          <p className="handwritten">
            Your system dashboard & profile overview &rarr;
          </p>
          {user.role === 'student' && <div className="student-dashboard-actions">
            <button type="button" className="btn-primary" onClick={onSchedule}>My weekly schedule</button>
            {profile?.studentType === 'normal' && <button type="button" className="btn-ghost" onClick={onSwapGroups}>Compare swap groups</button>}
            {profile?.studentType === 'advising' && <>
              <button type="button" className="btn-ghost" onClick={onPreferences}>Scheduling preferences</button>
              <button type="button" className="btn-ghost" onClick={onWallet}>My wallet</button>
              <a href="#profile" className="btn-ghost dashboard-advisor-link">My advisor</a>
              <a href="#academicHistory" className="btn-ghost dashboard-advisor-link">Academic history & transcript</a>
            </>}
          </div>}
        </div>

        <div className="card dashboard-card">
          <div className="profile-header-row">
            <div>
              <span className="badge badge-mint">{roleLabel}</span>
              {user.role === "student" && profile?.studentType && (
                <span
                  className="badge badge-butter"
                  style={{ marginLeft: "8px" }}
                >
                  {profile.studentType === "normal"
                    ? "Normal Student"
                    : "Advising Student"}
                </span>
              )}
            </div>
            <span className="account-status-dot">
              <span className="dot-active"></span> Active Account
            </span>
          </div>

          <div className="profile-grid">
            <div className="profile-item">
              <span className="form-label">Full Name</span>
              <p className="profile-value">{user.fullName}</p>
            </div>

            <div className="profile-item">
              <span className="form-label">GUC Email Address</span>
              <p className="profile-value">{user.email}</p>
            </div>

            <div className="profile-item">
              <span className="form-label">System Role</span>
              <p className="profile-value">{roleLabel}</p>
            </div>

            {user.role === "student" && profile && (
              <>
                <div className="profile-item">
                  <span className="form-label">Student ID</span>
                  <p className="profile-value">{profile.studentId}</p>
                </div>

                <div className="profile-item">
                  <span className="form-label">Faculty & Major</span>
                  <p className="profile-value">
                    {profile.faculty} - {profile.major}
                  </p>
                </div>

                <div className="profile-item">
                  <span className="form-label">Current Semester</span>
                  <p className="profile-value">
                    Semester {profile.currentSemester}
                  </p>
                </div>

                <div className="profile-item">
                  <span className="form-label">Academic Standing</span>
                  <p className="profile-value">
                    <span
                      className={`badge ${profile.academicStanding === "good" ? "badge-mint" : "badge-butter"}`}
                    >
                      {profile.academicStanding.toUpperCase()}
                    </span>
                  </p>
                </div>

                {profile.studentType === "advising" &&
                  profile.advisingReason && (
                    <div className="profile-item">
                      <span className="form-label">Advising Reason</span>
                      <p className="profile-value">{profile.advisingReason}</p>
                    </div>
                  )}
              </>
            )}
          </div>
        </div>
      </main>

      <style>{`
        .dashboard-container {
          min-height: 100vh;
          padding: 40px 20px var(--space-8) 20px;
          display: flex;
          flex-direction: column;
          align-items: center;
        }

        .dashboard-main {
          width: 100%;
          max-width: 800px;
        }

        .dashboard-header {
          margin-bottom: 24px;
          text-align: left;
        }

        .dashboard-header h1 {
          font-size: 36px;
          margin-bottom: 4px;
        }

        .student-dashboard-actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 24px; }
        .dashboard-advisor-link { text-decoration: none; }

        .dashboard-card {
          margin-top: 16px;
        }

        .profile-header-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding-bottom: 16px;
          border-bottom: 1px solid var(--stone);
          margin-bottom: 20px;
        }

        .account-status-dot {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 13px;
          color: var(--slate);
        }

        .dot-active {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background-color: var(--mint);
        }

        .profile-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(min(220px, 100%), 1fr));
          gap: 20px;
        }

        .profile-item {
          display: flex;
          flex-direction: column;
          min-width: 0;
          gap: 4px;
        }

        .profile-value {
          overflow-wrap: anywhere;
          font-size: 16px;
          font-weight: 500;
          color: var(--navy);
        }
      `}</style>
    </div>
  );
}
