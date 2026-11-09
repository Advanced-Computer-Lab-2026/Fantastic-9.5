import { useAuth } from "../hooks/useAuth.js";
import { Navbar } from "../components/Navbar.jsx";
import { ProfileContent } from "../components/ProfileContent.jsx";
import "./ProfilePage.css";

// Home page for every role: the signed-in user's profile. Staff reach the student
// directory from its own page (#students) in the nav bar.
export function DashboardPage() {
  const { user } = useAuth();

  if (!user) return null;

  return (
    <div className="profile-page">
      <Navbar />
      <main className="profile-main">
        <header className="profile-heading">
          <div>
            <h1>
              Welcome back, <span className="coral-text">{user.fullName}</span>
            </h1>
            <p>Your personal information and academic overview.</p>
          </div>
        </header>
        <ProfileContent />
      </main>
    </div>
  );
}
