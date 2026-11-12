import { BackLink } from '../components/BackLink.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { ScheduleTemplateEditor } from '../components/ScheduleTemplateEditor.jsx';
import './ScheduleTemplatePage.css';

export function ScheduleTemplatePage({ onBack, templateId = '', backLabel = 'student directory' }) {
  const editing = Boolean(templateId);

  return <div className="page template-page">
    <Navbar />
    <main className="page-main template-main">
      <BackLink label={backLabel} onClick={onBack} />
      <PageHeader badge={<span className="badge badge-cloud">Normal students · Coordinator</span>}
        title={<>{editing ? 'Update a' : 'Create a'} <span className="coral-text">schedule template</span></>}
        subtitle={editing ? 'Review the saved courses and groups, then save your changes.' : 'Build a standard week for one major, semester and study group.'} />
      <ScheduleTemplateEditor templateId={templateId} />
    </main>
  </div>;
}
