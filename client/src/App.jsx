import { MySlotRequestsPage } from './pages/MySlotRequestsPage.jsx';
import { useState } from 'react';
import { NotificationsPage } from './pages/NotificationsPage.jsx';
import { useAppPage } from './hooks/useAppPage.js';
import { AuthProvider } from './context/AuthContext.jsx';
import { useAuth } from './hooks/useAuth.js';
import { LoginPage } from './pages/LoginPage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { StudentDirectoryPage } from './pages/StudentDirectoryPage.jsx';
import { ScheduleTemplatePage } from './pages/ScheduleTemplatePage.jsx';
import { ScheduleTemplateDirectoryPage } from './pages/ScheduleTemplateDirectoryPage.jsx';
import { GroupAssignmentPage } from './pages/GroupAssignmentPage.jsx';
import { SchedulingPreferencesPage } from './pages/SchedulingPreferencesPage.jsx';
import { WalletPage } from './pages/WalletPage.jsx';
import { PaymentRecordUnavailable } from './components/PaymentRecordUnavailable.jsx';
import { ExtraHoursPage } from './pages/ExtraHoursPage.jsx';
import { ExtraHoursRequestsPage } from './pages/ExtraHoursRequestsPage.jsx';
import { StudentSchedulePage } from './pages/StudentSchedulePage.jsx';
import { SwapGroupsPage } from './pages/SwapGroupsPage.jsx';
import { TermsPage } from './pages/TermsPage.jsx';
import { CataloguePage } from './pages/CataloguePage.jsx';
import { AdvisorManagementPage } from './pages/AdvisorManagementPage.jsx';
import { AcademicHistoryPage } from './pages/AcademicHistoryPage.jsx';
import { ScheduleActivityPage } from './pages/ScheduleActivityPage.jsx';
import { PendingWorkPage } from './pages/PendingWorkPage.jsx';
import { CourseOfferingsPage } from './pages/CourseOfferingsPage.jsx';
import { GraduationPlanPage } from './pages/GraduationPlanPage.jsx';
import { MyGraduationPlanPage } from './pages/MyGraduationPlanPage.jsx';
import { ExtraHoursFinancePage } from './pages/ExtraHoursFinancePage.jsx';
import { SubmittedPlansPage } from './pages/SubmittedPlansPage.jsx';
import { SlotRequestsPage } from './pages/SlotRequestsPage.jsx';
import { MandatoryRemovalRequestsPage } from './pages/MandatoryRemovalRequestsPage.jsx';
import { CalendarPage } from './pages/CalendarPage.jsx';
import { goBack, isRoute } from './utils/navigation.js';

// Hash routes for authenticated views; anything unknown falls back to the dashboard.
const pages = { notifications: NotificationsPage };

function setPage(page) {
  window.location.hash = page === 'dashboard' ? 'home' : page;
}

function AppRoutes() {
  const { user, loading } = useAuth();
  const page = useAppPage();
  const [templateId, setTemplateId] = useState('');
  const [studentId, setStudentId] = useState('');
  // Term to pre-select when the Terms page opens Course offerings; dropped once you leave that page.
  // (The hash updates after the click, so clear on leaving Course offerings, not on "not there yet".)
  const [offeringsTermId, setOfferingsTermId] = useState('');
  const [lastPage, setLastPage] = useState(page);
  if (page !== lastPage) {
    setLastPage(page);
    if (lastPage === 'courseOfferings') setOfferingsTermId('');
  }

  if (loading) {
    return (
      <div className="app-loading">
        <p className="text-muted" role="status">Connecting to GUC Schedule…</p>
      </div>
    );
  }

  if (!user) return <LoginPage />;
  const Page = pages[page];
  if (Page) return <Page key={user.id} />;
  if (user.role === 'admin' && page === 'terms') return <TermsPage key={user.id} onViewOfferings={(termId) => { setOfferingsTermId(termId); setPage('courseOfferings'); }} />;
  if (user.role === 'admin' && isRoute(page, 'catalogue')) return <CataloguePage key={user.id} />;
  if ((user.role === 'student' && user.profile?.studentType === 'advising' && page === 'academicHistory')
    || (['advisor', 'coordinator'].includes(user.role) && page.startsWith('academicHistory/'))) {
    const historyStudentId = user.role === 'student' ? user.id : page.slice('academicHistory/'.length);
    return <AcademicHistoryPage key={`${user.id}:${historyStudentId}`} studentId={historyStudentId} onBack={goBack} />;
  }
  if (user.role === 'student' && user.profile?.studentType === 'advising' && page === 'myGraduationPlan') {
    return <MyGraduationPlanPage key={user.id} />;
  }
  if (user.role === 'advisor' && page.startsWith('graduationPlan/')) {
    const [planStudentId, query] = page.slice('graduationPlan/'.length).split('?');
    return <GraduationPlanPage key={`${user.id}:${planStudentId}`} studentId={planStudentId}
      initialTab={new URLSearchParams(query).get('tab') ?? ''} onBack={goBack} />;
  }
  if (user.role === 'coordinator' && page === 'advisors') {
    return <AdvisorManagementPage key={user.id} />;
  }
  if (user.role === 'student' && user.profile?.studentType === 'advising' && page === 'wallet') {
    return <WalletPage key={user.id} onBack={goBack} />;
  }
  const paymentHistoryRoute = isRoute(page, 'extraHours/history');
  const advisingStudent = user.role === 'student' && user.profile?.studentType === 'advising';
  if (advisingStudent && (paymentHistoryRoute || /^extraHours(?:\/[a-f\d]{24})?$/i.test(page))) {
    return <ExtraHoursPage key={user.id} page={page} />;
  }
  if (page.startsWith('extraHours/history/') && !advisingStudent) {
    return <PaymentRecordUnavailable />;
  }
  if (user.role === 'student' && user.profile?.studentType === 'advising' && page === 'preferences') {
    return <SchedulingPreferencesPage key={user.id} onBack={goBack} />;
  }
  if (user.role === 'student' && page === 'schedule') {
    return <StudentSchedulePage key={user.id} onBack={goBack} />;
  }
  if (user.role === 'student' && user.profile?.studentType === 'normal' && page === 'swapGroups') {
    return <SwapGroupsPage key={user.id} onBack={goBack} />;
  }
  if (user.role !== 'student' && page === 'studentSchedule' && studentId) {
    return <StudentSchedulePage key={studentId} studentId={studentId} onBack={goBack} />;
  }
  if (user.role === 'coordinator' && page === 'assignGroup') {
    return <GroupAssignmentPage key={studentId} studentId={studentId} onBack={goBack} />;
  }
  if (user.role === 'coordinator' && page === 'templates') {
    return <ScheduleTemplateDirectoryPage onBack={goBack}
      onEdit={(id) => { setTemplateId(id); setPage('editTemplate'); }} />;
  }
  if (user.role === 'coordinator' && (page === 'createTemplate' || page === 'editTemplate')) {
    return <ScheduleTemplatePage key={page === 'editTemplate' ? templateId : 'new'}
      templateId={page === 'editTemplate' ? templateId : ''} onBack={goBack} />;
  }
  if (['coordinator', 'admin'].includes(user.role) && page === 'scheduleActivity') {
    return <ScheduleActivityPage key={user.id} onBack={goBack} />;
  }
  if (['coordinator', 'admin'].includes(user.role) && isRoute(page, 'extraHoursFinance')) {
    return <ExtraHoursFinancePage key={user.id} />;
  }
  if (page.startsWith('extraHoursFinance/')) return <PaymentRecordUnavailable />;
  if (user.role === 'coordinator' && isRoute(page, 'extraHoursRequests')) {
    return <ExtraHoursRequestsPage key={user.id} onBack={goBack} />;
  }
  if (['advisor', 'coordinator'].includes(user.role) && page === 'submittedPlans') {
    return <SubmittedPlansPage key={user.id} onBack={goBack} />;
  }
  if (user.role === 'student' && user.profile?.studentType === 'advising' && page === 'slotRequests') return <MySlotRequestsPage key={user.id} />;
  if (['coordinator', 'advisor'].includes(user.role) && isRoute(page, 'slotRequests')) {
    return <SlotRequestsPage key={user.id} onBack={goBack} />;
  }
  if (user.role === 'coordinator' && isRoute(page, 'removalRequests')) {
    return <MandatoryRemovalRequestsPage key={user.id} onBack={goBack} />;
  }
  if (user.role === 'student' && page.split('?')[0] === 'calendar') {
    return <CalendarPage key={user.id} onBack={goBack} />;
  }
  if (user.role === 'coordinator' && page === 'pendingWork') {
    return <PendingWorkPage key={user.id} onBack={goBack} />;
  }
  if (user.role === 'admin' && page === 'courseOfferings') {
    return <CourseOfferingsPage key={user.id} initialTermId={offeringsTermId} onBack={goBack} />;
  }
  if (['admin', 'coordinator', 'advisor'].includes(user.role) && isRoute(page, 'students')) {
    return <StudentDirectoryPage key={user.id}
      onAssignGroup={(id) => { setStudentId(id); setPage('assignGroup'); }}
      onViewSchedule={(id) => { setStudentId(id); setPage('studentSchedule'); }} />;
  }
  return <DashboardPage key={user.id} />;
}

export default function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  );
}
