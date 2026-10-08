import { useState } from 'react';
import { NotificationsPage } from './pages/NotificationsPage.jsx';
import { ProfilePage } from './pages/ProfilePage.jsx';
import { useAppPage } from './hooks/useAppPage.js';
import { AuthProvider } from './context/AuthContext.jsx';
import { useAuth } from './hooks/useAuth.js';
import { LoginPage } from './pages/LoginPage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { ScheduleTemplatePage } from './pages/ScheduleTemplatePage.jsx';
import { ScheduleTemplateDirectoryPage } from './pages/ScheduleTemplateDirectoryPage.jsx';
import { GroupAssignmentPage } from './pages/GroupAssignmentPage.jsx';
import { SchedulingPreferencesPage } from './pages/SchedulingPreferencesPage.jsx';
import { WalletPage } from './pages/WalletPage.jsx';
import { StudentSchedulePage } from './pages/StudentSchedulePage.jsx';
import { SwapGroupsPage } from './pages/SwapGroupsPage.jsx';

// Hash routes for authenticated views; anything unknown falls back to the dashboard.
const pages = { profile: ProfilePage, notifications: NotificationsPage };

function setPage(page) {
  window.location.hash = page === 'dashboard' ? 'home' : page;
}

function AppRoutes() {
  const { user, loading } = useAuth();
  const page = useAppPage();
  const [templateId, setTemplateId] = useState('');
  const [returnTo, setReturnTo] = useState('dashboard');
  const [studentId, setStudentId] = useState('');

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
  const Page = pages[page];
  if (Page) return <Page key={user.id} />;
  if (user.role === 'student' && user.profile?.studentType === 'advising' && page === 'wallet') {
    return <WalletPage key={user.id} onBack={() => setPage('dashboard')} />;
  }
  if (user.role === 'student' && user.profile?.studentType === 'advising' && page === 'preferences') {
    return <SchedulingPreferencesPage key={user.id} onBack={() => setPage('dashboard')} />;
  }
  if (user.role === 'student' && page === 'schedule') {
    return <StudentSchedulePage key={user.id} onBack={() => setPage('dashboard')} />;
  }
  if (user.role === 'student' && user.profile?.studentType === 'normal' && page === 'swapGroups') {
    return <SwapGroupsPage key={user.id} onBack={() => setPage('dashboard')} />;
  }
  if (user.role !== 'student' && page === 'studentSchedule' && studentId) {
    return <StudentSchedulePage key={studentId} studentId={studentId} backLabel="student directory" onBack={() => setPage('dashboard')} />;
  }
  if (user.role === 'coordinator' && page === 'assignGroup') {
    return <GroupAssignmentPage key={studentId} studentId={studentId} onBack={() => setPage('dashboard')} />;
  }
  if (user.role === 'coordinator' && page === 'templates') {
    return <ScheduleTemplateDirectoryPage onBack={() => setPage('dashboard')}
      onCreate={() => { setReturnTo('templates'); setPage('createTemplate'); }}
      onEdit={(id) => { setTemplateId(id); setReturnTo('templates'); setPage('editTemplate'); }} />;
  }
  if (user.role === 'coordinator' && (page === 'createTemplate' || page === 'editTemplate')) {
    return <ScheduleTemplatePage key={page === 'editTemplate' ? templateId : 'new'}
      templateId={page === 'editTemplate' ? templateId : ''}
      backLabel={returnTo === 'templates' ? 'templates' : 'student directory'} onBack={() => setPage(returnTo)} />;
  }
  return <DashboardPage key={user.id} onCreateTemplate={() => { setReturnTo('dashboard'); setPage('createTemplate'); }}
    onManageTemplates={() => setPage('templates')}
    onAssignGroup={(id) => { setStudentId(id); setPage('assignGroup'); }}
    onViewSchedule={(id) => { setStudentId(id); setPage('studentSchedule'); }}
    onSchedule={() => setPage('schedule')} onSwapGroups={() => setPage('swapGroups')}
    onPreferences={() => setPage('preferences')} onWallet={() => setPage('wallet')} />;
}

export default function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  );
}
