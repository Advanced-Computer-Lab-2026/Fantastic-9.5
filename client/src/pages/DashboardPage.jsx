import { useAuth } from "../hooks/useAuth.js";
import { Navbar } from "../components/Navbar.jsx";
import { PageHeader } from "../components/PageHeader.jsx";
import { ProfileContent } from "../components/ProfileContent.jsx";
import { DashboardAttention } from "../components/DashboardAttention.jsx";
import "./ProfilePage.css";

// Home page for every role: what needs the user now ("Needs your attention"), then the signed-in user's profile.
export function DashboardPage() {
  const { user } = useAuth();

  if (!user) return null;

  return (
    <div className="page profile-page">
      <Navbar />
      <main className="page-main profile-main">
        <PageHeader title="Dashboard" />
        <DashboardAttention />
        <ProfileContent />
      </main>
    </div>
  );
}
