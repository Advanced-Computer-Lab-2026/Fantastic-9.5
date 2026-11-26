import { BackLink } from '../components/BackLink.jsx';
import { GraduationPlanWorkspace } from '../components/GraduationPlanWorkspace.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import './GraduationPlanPage.css';

// #103–#108 for one advising student on its own page, reached from notifications and the submitted-plans list.
// The same workspace is the "Graduation plan" tab of the student details in the directory.
export function GraduationPlanPage({ studentId, initialTab = '', onBack }) {
  return <div className="plan-page"><Navbar /><main className="page-main plan-main">
    <BackLink onClick={onBack} />
    <PageHeader title={<>Graduation <span className="coral-text">plan</span></>} />
    <GraduationPlanWorkspace studentId={studentId} initialTab={initialTab} showStudent />
  </main></div>;
}
