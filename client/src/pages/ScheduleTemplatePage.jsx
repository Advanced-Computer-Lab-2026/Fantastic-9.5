import { BackLink } from '../components/BackLink.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { ScheduleTemplateEditor } from '../components/ScheduleTemplateEditor.jsx';
import './ScheduleTemplatePage.css';

export function ScheduleTemplatePage({ onBack, templateId = '', backLabel = 'student directory' }) {
  const editing = Boolean(templateId);

  return <div className="template-page">
    <Navbar />
    <main className="template-main">
      <BackLink label={backLabel} onClick={onBack} />
      <header className="template-header">
        <span className="badge badge-cloud">Normal students · Coordinator</span>
        <h1>{editing ? 'Update a' : 'Create a'} <span className="coral-text">schedule template</span></h1>
        <p>{editing ? 'Review the saved courses and groups, then save your changes.' : 'Build a standard week for one major, semester and study group.'}</p>
      </header>
      <ScheduleTemplateEditor templateId={templateId} />
    </main>
  </div>;
}
