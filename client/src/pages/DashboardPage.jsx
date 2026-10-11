import { useAuth } from "../hooks/useAuth.js";
import { Navbar } from "../components/Navbar.jsx";
import { ProfileContent } from "../components/ProfileContent.jsx";
import { StudentDirectoryPage } from "./StudentDirectoryPage.jsx";
import { AdvisingStudentDirectoryPage } from "./AdvisingStudentDirectoryPage.jsx";
import "./ProfilePage.css";

export function DashboardPage({ onCreateTemplate, onManageTemplates, onAssignGroup, onViewSchedule, onSelectAdvisingStudent }) {
  const { user } = useAuth();

  if (!user) return null;

  if (['admin', 'coordinator', 'advisor'].includes(user.role)) {
    return <StudentDirectoryPage onCreateTemplate={onCreateTemplate} onManageTemplates={onManageTemplates}
      onAssignGroup={onAssignGroup} onViewSchedule={onViewSchedule} />;
  }

  if (user.role === "advisor") {
    return <AdvisingStudentDirectoryPage onSelectStudent={onSelectAdvisingStudent} />;
  }

  return (
    <div className="profile-page">
      <Navbar />
      <main className="profile-main">
        <header className="profile-heading">
          <h1>
            Welcome back, <span className="coral-text">{user.fullName}</span>
          </h1>
          <p>Your personal information and academic overview.</p>
        </header>
        <ProfileContent />
      </main>
    </div>
  );
}
