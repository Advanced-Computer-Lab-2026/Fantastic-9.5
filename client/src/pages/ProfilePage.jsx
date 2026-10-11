import { BackLink } from '../components/BackLink.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { ProfileDetails } from '../components/ProfileDetails.jsx';
import { useProfile } from '../hooks/useProfile.js';
import './ProfilePage.css';

export function ProfilePage() {
  const { profile, loading, error, retry } = useProfile();
  return (
    <div className="profile-page">
      <Navbar />
      <main className="profile-main">
        <BackLink href="#home" />
        <header className="profile-heading">
          <h1>My <span className="coral-text">profile</span></h1>
          <p>Your personal information and academic overview.</p>
        </header>
        {loading && <section className="card" role="status">Loading your profile…</section>}
        {error && (
          <section className="card">
            <p className="profile-error" role="alert">{error}</p>
            <button type="button" className="btn-primary" onClick={retry}>Try again</button>
          </section>
        )}
        {!loading && !error && !profile && (
          <section className="card">
            <p className="profile-empty">Your profile is not available. Please try again or contact an administrator.</p>
            <button type="button" className="btn-primary" onClick={retry}>Try again</button>
          </section>
        )}
        {!loading && !error && profile && <ProfileDetails profile={profile} />}
      </main>
    </div>
  );
}
