import { useAuth } from "../hooks/useAuth.js";
import { Navbar } from "../components/Navbar.jsx";
import { PageHeader } from "../components/PageHeader.jsx";
import { ProfileContent } from "../components/ProfileContent.jsx";
import "./ProfilePage.css";

// Home page for every role: the signed-in user's profile. Staff reach the student
// directory from its own page (#students) in the nav bar.
export function DashboardPage() {
  const { user } = useAuth();

  if (!user) return null;

  return (
    <div className="page profile-page">
      <Navbar />
      <main className="page-main profile-main">
        <PageHeader title={<>Welcome back, <span className="coral-text">{user.fullName}</span></>}
          subtitle="Your personal information and academic overview." />
        <ProfileContent />
      </main>
    </div>
  );
}
