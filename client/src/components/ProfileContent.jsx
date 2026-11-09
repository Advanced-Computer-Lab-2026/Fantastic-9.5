import { LoadingState } from './LoadingState.jsx';
import { ProfileDetails } from './ProfileDetails.jsx';
import { useProfile } from '../hooks/useProfile.js';
import '../pages/ProfilePage.css';

// Loads and shows the signed-in user's profile with loading, error and empty states.
// Shared by the dashboard and the "My profile" page so the two always match.
export function ProfileContent() {
  const { profile, loading, error, retry } = useProfile();
  if (loading) return <LoadingState label="Loading your profile…" rows={4} />;
  if (error) {
    return (
      <section className="card">
        <p className="profile-error" role="alert">{error}</p>
        <button type="button" className="btn-primary" onClick={retry}>Try again</button>
      </section>
    );
  }
  if (!profile) {
    return (
      <section className="card">
        <p className="profile-empty">Your profile is not available. Please try again or contact an administrator.</p>
        <button type="button" className="btn-primary" onClick={retry}>Try again</button>
      </section>
    );
  }
  return <ProfileDetails profile={profile} />;
}
