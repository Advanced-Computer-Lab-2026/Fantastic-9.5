import { Navbar } from '../components/Navbar.jsx';
import { ScheduleTemplateEditor } from '../components/ScheduleTemplateEditor.jsx';
import './ScheduleTemplatePage.css';

// #templates/new and #templates/<id>: the template builder (it draws its own header and Back control so
// it can warn about unsaved changes).
export function ScheduleTemplatePage({ onBack, templateId = '' }) {
  return <div className="page template-page">
    <Navbar />
    <main className="page-main template-main">
      <ScheduleTemplateEditor templateId={templateId} onBack={onBack} />
    </main>
  </div>;
}
