import { BackLink } from '../components/BackLink.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { ProfileContent } from '../components/ProfileContent.jsx';
import './ProfilePage.css';

// #4 for every role: the signed-in user's own profile, opened from their name in the navigation.
export function ProfilePage() {
  return (
    <div className="page profile-page">
      <Navbar />
      <main className="page-main profile-main">
        <BackLink />
        <PageHeader title="My profile" />
        <ProfileContent />
      </main>
    </div>
  );
}
