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
          {import.meta.env.DEV && (
            <a className="btn-ghost profile-mailbox-link" href={`#mailbox/${encodeURIComponent(user.email)}`}>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"
                strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="3" y="5" width="18" height="14" rx="2" />
                <path d="m3 7 9 6 9-6" />
              </svg>
              Mailbox
            </a>
          )}
        </header>
        <ProfileContent />
      </main>
    </div>
  );
}
