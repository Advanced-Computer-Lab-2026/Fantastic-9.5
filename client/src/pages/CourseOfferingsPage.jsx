import { useState } from 'react';
import { addSlotApi, deleteOfferingApi, deleteSlotApi, setPublicationApi, updateOfferingApi, updateSlotApi } from '../api/courseOfferingsApi.js';
import { BackLink } from '../components/BackLink.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { InstantSearch } from '../components/InstantSearch.jsx';
import { OfferingCreateForm } from '../components/OfferingCreateForm.jsx';
import { OfferingDetails } from '../components/OfferingDetails.jsx';
import { OfferingList } from '../components/OfferingList.jsx';
import { SectionTabs } from '../components/SectionTabs.jsx';
import { useConfirm } from '../hooks/useConfirm.js';
import { useCourseOfferings } from '../hooks/useCourseOfferings.js';
import { useInstantSearch } from '../hooks/useInstantSearch.js';
import { useOfferingTerms } from '../hooks/useOfferingTerms.js';
import { searchSummary } from '../utils/search.js';
import { capitalize } from '../utils/scheduleFormat.js';
import './CourseOfferingsPage.css';

const TABS = [
  { id: 'search', label: 'Search offerings' },
  { id: 'all', label: 'All offerings' },
  { id: 'create', label: 'Create offering' },
];
const noFilters = { termId: '', publication: 'all', search: '' };
const OFFERING_NOUN = { singular: 'offering', plural: 'offerings' };
const offeringFields = (offering) => [
  offering.course.code, offering.course.name, offering.term.academicYear, offering.term.season,
  offering.isPublished ? 'published' : 'unpublished',
];

// Sections: "search" (filters with the matching offerings listed live, plus details), "all" (every
// offering, filtered in the browser as you type) and "create" (#22).
export function CourseOfferingsPage({ onBack }) {
  const { confirm, dialogProps } = useConfirm();
  const { terms, error: termsError } = useOfferingTerms();
  const [view, setView] = useState('search');
  const [filters, setFilters] = useState(noFilters);
  const [selectedId, setSelectedId] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const showsList = view === 'search' || view === 'all';
  const { offerings, loading, error: listError, reload } = useCourseOfferings(view === 'all' ? noFilters : filters, showsList);
  const { query: allQuery, setQuery: setAllQuery, results: allResults } = useInstantSearch(offerings, offeringFields);
  const listedOfferings = view === 'all' ? allResults : offerings;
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

  const publication = async (offering, isPublished) => {
    if (!isPublished && !(await confirm({
      title: `Unpublish ${offering.course.code}?`,
      message: 'It can no longer be scheduled until it is republished.',
      confirmLabel: 'Unpublish', cancelLabel: 'Keep published',
    }))) return null;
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
  const deleteSlot = async (offering, slot) => {
    if (!(await confirm({
      title: `Delete ${slot.type} group ${slot.groupNumber}?`,
      message: `It is removed from ${offering.course.code}. Templates that use it will be unpublished for review.`,
      confirmLabel: 'Delete group', cancelLabel: 'Keep group', destructive: true,
    }))) return null;
    return act(() => deleteSlotApi(offering._id, slot._id), 'Group deleted.');
  };
  const deleteOffering = async (offering) => {
    if (!(await confirm({
      title: `Delete the ${offering.course.code} offering?`,
      message: 'It will also be removed from schedule templates, which will be unpublished for review. This cannot be undone.',
      confirmLabel: 'Delete offering', cancelLabel: 'Keep offering', destructive: true,
    }))) return;
    if (await act(() => deleteOfferingApi(offering._id), `${offering.course.code} offering deleted.`)) setSelectedId('');
  };

  const shownError = error || listError || termsError;
  const termLabel = terms.find((term) => term._id === filters.termId);

  return (
    <div className="page">
      <Navbar />
      <main className="page-main">
        {onBack && <BackLink onClick={onBack} />}
        <PageHeader badge={<span className="badge badge-mint">Administrator</span>}
          title={<>Course <span className="coral-text">offerings</span></>}
          subtitle="Publish, edit and monitor the groups and seats students are scheduled into." />

        <SectionTabs label="Course offering sections" tabs={TABS} active={view} onChange={goTo} />

        {view === 'search' && (
          <section className="offerings-filters" aria-label="Course offering filters">
            <label className="form-group"><span className="form-label">Academic term</span>
              <select className="form-input" value={filters.termId} onChange={(event) => setFilters({ ...filters, termId: event.target.value })}>
                <option value="">All terms</option>
                {terms.map((term) => <option key={term._id} value={term._id}>{term.academicYear} · {capitalize(term.season)}</option>)}
              </select>
            </label>
            <label className="form-group"><span className="form-label">Publication</span>
              <select className="form-input" value={filters.publication} onChange={(event) => setFilters({ ...filters, publication: event.target.value })}>
                <option value="all">All statuses</option>
                <option value="published">Published only</option>
                <option value="unpublished">Unpublished only</option>
              </select>
            </label>
            <InstantSearch label="Search course" placeholder="Code or title, e.g. CSEN 503" value={filters.search}
              onChange={(value) => setFilters({ ...filters, search: value })}
              summary={loading ? 'Searching…' : `${offerings.length} ${offerings.length === 1 ? 'offering matches' : 'offerings match'}`} />
          </section>
        )}

        {shownError && <div className="alert-error" role="alert">{shownError}</div>}
        {notice && <div className="alert-success" role="status">{notice}</div>}
        {view === 'all' && (
          <section className="card instant-search-card" aria-label="Search all offerings">
            <InstantSearch label="Search offerings" placeholder="Course code or title, term, or published / unpublished"
              value={allQuery} onChange={setAllQuery}
              summary={loading ? 'Loading offerings…' : searchSummary(allQuery, allResults.length, offerings.length, OFFERING_NOUN)} />
          </section>
        )}

        {showsList && (
          <div className={`offerings-layout${selected ? ' has-selection' : ''}`}>
            <OfferingList offerings={listedOfferings} loading={loading} selectedId={selectedId} onSelect={setSelectedId}
              onCreate={() => goTo('create')}
              title={view === 'all' ? 'All offerings' : 'Available offerings'}
              eyebrow={view === 'search' && termLabel ? `${termLabel.academicYear} / ${capitalize(termLabel.season)}` : ''} />
            <OfferingDetails key={selected?._id} offering={selected} onPublication={publication} onSave={saveOffering}
              onDeleteSlot={deleteSlot} onDelete={deleteOffering} onClose={() => setSelectedId('')} />
          </div>
        )}

        {view === 'create' && <OfferingCreateForm terms={terms} onCreated={created} />}
        <ConfirmDialog {...dialogProps} />
      </main>
    </div>
  );
}
