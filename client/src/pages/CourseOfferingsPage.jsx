import { useState } from 'react';
import { addSlotApi, deleteOfferingApi, deleteSlotApi, setPublicationApi, updateOfferingApi, updateSlotApi } from '../api/courseOfferingsApi.js';
import { BackLink } from '../components/BackLink.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { OfferingCreateForm } from '../components/OfferingCreateForm.jsx';
import { OfferingDetails } from '../components/OfferingDetails.jsx';
import { OfferingList } from '../components/OfferingList.jsx';
import { SectionTabs } from '../components/SectionTabs.jsx';
import { useCourseOfferings } from '../hooks/useCourseOfferings.js';
import { useOfferingTerms } from '../hooks/useOfferingTerms.js';
import { capitalize } from '../utils/scheduleFormat.js';
import './CourseOfferingsPage.css';

const TABS = [
  { id: 'search', label: 'Search offerings' },
  { id: 'all', label: 'All offerings' },
  { id: 'create', label: 'Create offering' },
];
const noFilters = { termId: '', publication: 'all', search: '' };

// Sections: "search" (filters) -> "results" (list + details), "all" (every offering) and "create" (#22).
export function CourseOfferingsPage({ onBack }) {
  const { terms, error: termsError } = useOfferingTerms();
  const [view, setView] = useState('search');
  const [filters, setFilters] = useState(noFilters);
  const [selectedId, setSelectedId] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const showsList = view === 'results' || view === 'all';
  const { offerings, loading, error: listError, reload } = useCourseOfferings(view === 'all' ? noFilters : filters, showsList);
  const selected = offerings.find((offering) => offering._id === selectedId) ?? null;

  function goTo(next) { setView(next); setNotice(''); setError(''); }

  // Runs one change and reloads the list; returns whether it succeeded so forms know when to close.
  async function act(change, message) {
    setError('');
    setNotice('');
    try {
      const result = await change();
      setNotice(message);
      reload();
      return result ?? true;
    } catch (requestError) {
      setError(requestError.message);
      reload(); // an earlier step of a multi-step save may already have been applied
      return false;
    }
  }

  function created(offering) {
    setSelectedId(offering._id);
    setView('all');
    setNotice(`${offering.course.code} offering created${offering.isPublished ? ' and published' : ' as unpublished'}.`);
    setError('');
  }

  const publication = (offering, isPublished) => {
    if (!isPublished && !window.confirm(`Unpublish ${offering.course.code}? It can no longer be scheduled until republished.`)) return null;
    return act(() => setPublicationApi(offering._id, isPublished), `${offering.course.code} ${isPublished ? 'published' : 'unpublished'}.`);
  };
  // Applies the offering details, then each changed group, then new groups; stops at the first rejection.
  const saveOffering = (offering, { details, slotUpdates, newSlots }) => {
    if (!details && slotUpdates.length === 0 && newSlots.length === 0) {
      setNotice('No changes to save.');
      return true;
    }
    return act(async () => {
      if (details) await updateOfferingApi(offering._id, details);
      for (const { slotId, body } of slotUpdates) await updateSlotApi(offering._id, slotId, body);
      for (const slot of newSlots) await addSlotApi(offering._id, slot);
    }, `${offering.course.code} offering updated.`);
  };
  const deleteSlot = (offering, slot) => {
    if (!window.confirm(`Delete ${slot.type} group ${slot.groupNumber} of ${offering.course.code}? Templates that use it will be unpublished for review.`)) return null;
    return act(() => deleteSlotApi(offering._id, slot._id), 'Group deleted.');
  };
  const deleteOffering = async (offering) => {
    if (!window.confirm(`Delete the ${offering.course.code} offering? It will also be removed from schedule templates, which will be unpublished for review. This cannot be undone.`)) return;
    if (await act(() => deleteOfferingApi(offering._id), `${offering.course.code} offering deleted.`)) setSelectedId('');
  };

  const shownError = error || listError || termsError;
  const termLabel = terms.find((term) => term._id === filters.termId);

  return (
    <>
      <Navbar />
      <main className="admin-shell">
        {onBack && <BackLink onClick={onBack} />}
        <header className="topbar">
          <div>
            <p className="eyebrow">University Management System</p>
            <h1>Course offerings</h1>
          </div>
          <div className="detail-actions"><div className="admin-badge"><span className="status-dot" /> Administrator</div></div>
        </header>

        <SectionTabs label="Course offering sections" tabs={TABS} active={view === 'results' ? 'search' : view} onChange={goTo} />

        {view === 'search' && (
          <section className="toolbar" aria-label="Course offering filters">
            <label>Academic term
              <select value={filters.termId} onChange={(event) => setFilters({ ...filters, termId: event.target.value })}>
                <option value="">All terms</option>
                {terms.map((term) => <option key={term._id} value={term._id}>{term.academicYear} · {capitalize(term.season)}</option>)}
              </select>
            </label>
            <label>Publication
              <select value={filters.publication} onChange={(event) => setFilters({ ...filters, publication: event.target.value })}>
                <option value="all">All statuses</option>
                <option value="published">Published only</option>
                <option value="unpublished">Unpublished only</option>
              </select>
            </label>
            <label className="search-field">Search course
              <input value={filters.search} onChange={(event) => setFilters({ ...filters, search: event.target.value })} placeholder="Code or title" />
            </label>
            <div className="toolbar-actions"><button className="btn-primary" type="button" onClick={() => goTo('results')}>Show</button></div>
          </section>
        )}

        {shownError && <div className="alert" role="alert">{shownError}</div>}
        {notice && <div className="success-message" role="status">{notice}</div>}
        {view === 'results' && <BackLink label="search" onClick={() => goTo('search')} />}

        {showsList && (
          <div className="workspace-grid">
            <OfferingList offerings={offerings} loading={loading} selectedId={selectedId} onSelect={setSelectedId}
              title={view === 'all' ? 'All offerings' : 'Available offerings'}
              eyebrow={view === 'results' && termLabel ? `${termLabel.academicYear} / ${capitalize(termLabel.season)}` : ''} />
            <OfferingDetails key={selected?._id} offering={selected} onPublication={publication} onSave={saveOffering}
              onDeleteSlot={deleteSlot} onDelete={deleteOffering} />
          </div>
        )}

        {view === 'create' && <OfferingCreateForm terms={terms} onCreated={created} />}
      </main>
    </>
  );
}
