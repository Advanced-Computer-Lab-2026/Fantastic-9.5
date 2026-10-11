import { BackLink } from '../components/BackLink.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { ProfileContent } from '../components/ProfileContent.jsx';
import './ProfilePage.css';

export function ProfilePage() {
  return (
    <div className="profile-page">
      <Navbar />
      <main className="profile-main">
        <BackLink href="#home" />
        <header className="profile-heading">
          <h1>My <span className="coral-text">profile</span></h1>
          <p>Your personal information and academic overview.</p>
        </header>
        <ProfileContent />
      </main>
    </div>
  );
}
