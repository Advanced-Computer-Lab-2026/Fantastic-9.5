import { NotificationsPage } from './pages/NotificationsPage.jsx';
import { ProfilePage } from './pages/ProfilePage.jsx';
import { useAppPage } from './hooks/useAppPage.js';
import { AuthProvider } from './context/AuthContext.jsx';
import { useAuth } from './hooks/useAuth.js';
import { LoginPage } from './pages/LoginPage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';

// Hash routes for authenticated views; anything unknown falls back to the dashboard.
const pages = { profile: ProfilePage, notifications: NotificationsPage };

function AppRoutes() {
  const { user, loading } = useAuth();
  const page = useAppPage();

  if (loading) {
    return (
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '100vh',
        fontFamily: 'var(--font-ui)',
        color: 'var(--navy)',
      }}>
        <div className="card" style={{ textAlign: 'center', padding: '32px' }}>
          <span className="badge badge-mint" style={{ marginBottom: '12px' }}>Loading</span>
          <p>Connecting to GUC Scheduling System...</p>
        </div>
      </div>
    );
  }

  if (!user) return <LoginPage />;
  const Page = pages[page] ?? DashboardPage;
  return <Page key={user.id} />;
}

export default function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  );
}
