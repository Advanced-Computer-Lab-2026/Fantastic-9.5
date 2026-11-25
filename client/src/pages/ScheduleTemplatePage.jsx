import { BackLink } from '../components/BackLink.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { ScheduleTemplateEditor } from '../components/ScheduleTemplateEditor.jsx';
import './ScheduleTemplatePage.css';

export function ScheduleTemplatePage({ onBack, templateId = '', backLabel }) {
  const editing = Boolean(templateId);

  return <div className="page template-page">
    <Navbar />
    <main className="page-main template-main">
      <BackLink label={backLabel} onClick={onBack} />
      <PageHeader
        title={<>{editing ? 'Update a' : 'Create a'} <span className="coral-text">schedule template</span></>} />
      <ScheduleTemplateEditor templateId={templateId} />
    </main>
  </div>;
}
