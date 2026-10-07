import { NotificationsPage } from './pages/NotificationsPage.jsx';
import { useAppPage } from './hooks/useAppPage.js';
import { AuthProvider } from './context/AuthContext.jsx';
import { useAuth } from './hooks/useAuth.js';
import { LoginPage } from './pages/LoginPage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';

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
  return page === 'notifications' ? <NotificationsPage key={user.id} /> : <DashboardPage />;
}

export default function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  );
}
