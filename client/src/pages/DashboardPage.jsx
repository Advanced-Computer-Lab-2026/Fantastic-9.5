import { useAuth } from "../hooks/useAuth.js";
import { Navbar } from "../components/Navbar.jsx";
import { PageHeader } from "../components/PageHeader.jsx";
import { ProfileContent } from "../components/ProfileContent.jsx";
import { ActionItems } from "../components/ActionItems.jsx";
import "./ProfilePage.css";

// Home page. Students see their own information; Administrators, Coordinators and Advisors see only
// their action items (the navigation already lists every page).
export function DashboardPage() {
  const { user } = useAuth();

  if (!user) return null;
  const isStudent = user.role === 'student';

  return (
    <div className="page profile-page">
      <Navbar />
      <main className="page-main profile-main">
        <PageHeader title={isStudent ? 'Dashboard' : 'Action items'} />
        {isStudent ? <ProfileContent /> : <ActionItems />}
      </main>
    </div>
  );
}
