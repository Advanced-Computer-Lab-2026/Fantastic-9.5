import { useState } from 'react';
import { AuthProvider } from './context/AuthContext.jsx';
import { useAuth } from './hooks/useAuth.js';
import { LoginPage } from './pages/LoginPage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { ScheduleTemplatePage } from './pages/ScheduleTemplatePage.jsx';

function AppRoutes() {
  const { user, loading } = useAuth();
  const [page, setPage] = useState('dashboard');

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
  if (user.role === 'coordinator' && page === 'createTemplate') {
    return <ScheduleTemplatePage onBack={() => setPage('dashboard')} />;
  }
  return <DashboardPage onCreateTemplate={() => setPage('createTemplate')} />;
}

export default function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  );
}
