import { useEffect, useMemo, useState } from 'react'
import { deleteCourseOffering, deleteCourseOfferingSlot, fetchCourseOffering, fetchCourseOfferings, updateCourseOffering, updateCourseOfferingPublication, updateCourseOfferingSlot } from '../api/courseOfferingsApi'
import { BackLink } from '../components/BackLink.jsx'
import { Navbar } from '../components/Navbar.jsx'
import { SectionTabs } from '../components/SectionTabs.jsx'
import './CourseOfferingsPage.css'

const TABS = [
  { id: 'search', label: 'Search offerings' },
  { id: 'all', label: 'All offerings' },
]

export function CourseOfferingsPage({ onBack }) {
  const [offerings, setOfferings] = useState([])
  const [selectedOffering, setSelectedOffering] = useState(null)
  const [academicYear, setAcademicYear] = useState('2026/2027')
  const [term, setTerm] = useState('Fall')
  const [status, setStatus] = useState('published')
  const [search, setSearch] = useState('')
  // Sections: 'search' (filters) -> 'results' (list + details), and 'all' (unfiltered list + details).
  const [view, setView] = useState('search')
  const [loadedKey, setLoadedKey] = useState('')
  const [error, setError] = useState('')
  const [editingOffering, setEditingOffering] = useState(false)
  const [offeringForm, setOfferingForm] = useState(null)
  const [slotForm, setSlotForm] = useState(null)
  const [actionMessage, setActionMessage] = useState('')
  const selectedOfferingId = selectedOffering?.id

  const showsList = view !== 'search'
  const listKey = view === 'all' ? 'all' : JSON.stringify({ academicYear, term, status })
  const isLoading = showsList && loadedKey !== listKey

  useEffect(() => {
    if (!showsList) return undefined
    let isCurrent = true
    const filters = {}
    if (listKey !== 'all') {
      const active = JSON.parse(listKey)
      filters.academicYear = active.academicYear
      filters.term = active.term
      if (active.status !== 'all') filters.publicationStatus = active.status
    }

    fetchCourseOfferings(filters)
      .then((data) => {
        if (!isCurrent) return
        setOfferings(data)
        setError('')
        setSelectedOffering((current) => current && data.some((item) => item.id === current.id) ? current : data[0] || null)
        setLoadedKey(listKey)
      })
      .catch((requestError) => {
        if (!isCurrent) return
        setError(requestError.message)
        setOfferings([])
        setLoadedKey(listKey)
      })

    return () => { isCurrent = false }
  }, [showsList, listKey])

  useEffect(() => {
    if (!selectedOfferingId) return undefined
    let isCurrent = true
    fetchCourseOffering(selectedOfferingId)
      .then((data) => isCurrent && setSelectedOffering(data))
      .catch((requestError) => isCurrent && setError(requestError.message))
    return () => { isCurrent = false }
  }, [selectedOfferingId])

  const visibleOfferings = useMemo(() => {
    const query = view === 'results' ? search.trim().toLowerCase() : ''
    if (!query) return offerings
    return offerings.filter(({ course }) => `${course.code} ${course.name}`.toLowerCase().includes(query))
  }, [offerings, search, view])

  const beginOfferingEdit = () => {
    setActionMessage('')
    setOfferingForm({
      academicYear: selectedOffering.academicYear,
      term: selectedOffering.term,
      assignedInstructors: selectedOffering.assignedInstructors.join(', '),
      eligibleMajors: selectedOffering.eligibleMajors.join(', '),
      eligibleSemesters: selectedOffering.eligibleSemesters.join(', '),
      publicationStatus: selectedOffering.publicationStatus,
    })
    setEditingOffering(true)
  }

  const saveOffering = async (event) => {
    event.preventDefault()
    try {
      const updated = await updateCourseOffering(selectedOffering.id, {
        ...offeringForm,
        assignedInstructors: offeringForm.assignedInstructors.split(',').map((item) => item.trim()).filter(Boolean),
        eligibleMajors: offeringForm.eligibleMajors.split(',').map((item) => item.trim()).filter(Boolean),
        eligibleSemesters: offeringForm.eligibleSemesters.split(',').map((item) => Number(item.trim())).filter((item) => Number.isInteger(item)),
      })
      setSelectedOffering(updated)
      setOfferings((current) => current.map((item) => item.id === updated.id ? updated : item))
      setEditingOffering(false)
      setActionMessage('Offering details updated.')
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const beginSlotEdit = (slot, index) => {
    setActionMessage('')
    setSlotForm({ index, type: slot.type, groupNumber: slot.groupNumber, day: slot.day, startTime: slot.startTime, endTime: slot.endTime, room: slot.room, maximumCapacity: slot.maximumCapacity })
  }

  const saveSlot = async (event) => {
    event.preventDefault()
    try {
      const { index, ...updates } = slotForm
      const updated = await updateCourseOfferingSlot(selectedOffering.id, index, { ...updates, maximumCapacity: Number(updates.maximumCapacity) })
      setSelectedOffering(updated)
      setOfferings((current) => current.map((item) => item.id === updated.id ? updated : item))
      setSlotForm(null)
      setActionMessage('Slot details updated.')
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const removeOffering = async () => {
    if (!window.confirm(`Delete the ${selectedOffering.course.code} offering?`)) return
    try {
      await deleteCourseOffering(selectedOffering.id)
      setOfferings((current) => current.filter((item) => item.id !== selectedOffering.id))
      setSelectedOffering(null)
      setActionMessage('Offering deleted.')
      setError('')
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const removeSlot = async (index) => {
    const slot = selectedOffering.slots[index]
    if (!window.confirm(`Delete this ${slot.type} group?`)) return
    try {
      const updated = await deleteCourseOfferingSlot(selectedOffering.id, index)
      setSelectedOffering(updated)
      setOfferings((current) => current.map((item) => item.id === updated.id ? updated : item))
      setActionMessage('Slot deleted.')
      setError('')
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const togglePublication = async () => {
    const nextStatus = selectedOffering.publicationStatus === 'published' ? 'unpublished' : 'published'
    if (nextStatus === 'unpublished' && !window.confirm('Unpublish this offering? Dependent schedules or assignments will block the action.')) return
    try {
      const updated = await updateCourseOfferingPublication(selectedOffering.id, nextStatus)
      setOfferings((current) => current.map((item) => item.id === updated.id ? updated : item))
      setSelectedOffering(updated)
      setActionMessage(`Offering ${nextStatus}.`)
      setError('')
    } catch (requestError) {
      setError(requestError.message)
    }
  }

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
        <div className="detail-actions">
          <div className="admin-badge"><span className="status-dot" /> Administrator</div>
        </div>
      </header>

      <SectionTabs label="Course offering sections" tabs={TABS} active={view === 'results' ? 'search' : view}
        onChange={(next) => { setView(next); setActionMessage(''); setError('') }} />

      {view === 'search' && <section className="toolbar" aria-label="Course offering filters">
        <label>Academic year<select value={academicYear} onChange={(event) => setAcademicYear(event.target.value)}><option value="2026/2027">2026/2027</option><option value="2027/2028">2027/2028</option></select></label>
        <label>Term<select value={term} onChange={(event) => setTerm(event.target.value)}><option value="Fall">Fall</option><option value="Spring">Spring</option><option value="Winter">Winter</option></select></label>
        <label>Publication<select value={status} onChange={(event) => setStatus(event.target.value)}><option value="published">Published only</option><option value="unpublished">Unpublished only</option><option value="all">All statuses</option></select></label>
        <label className="search-field">Search course<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Code or title" /></label>
        <div className="toolbar-actions"><button className="btn-primary" type="button" onClick={() => setView('results')}>Show</button></div>
      </section>}

      {error && <div className="alert" role="alert">{error}</div>}

      {view === 'results' && <BackLink label="search" onClick={() => setView('search')} />}

      {showsList && <div className="workspace-grid">
        <section className="list-panel" aria-labelledby="offering-list-title">
          <div className="panel-heading"><div>{view !== 'all' && <p className="eyebrow">{academicYear} / {term}</p>}<h2 id="offering-list-title">{view === 'all' ? 'All offerings' : 'Available offerings'}</h2></div><span className="count-pill">{visibleOfferings.length}</span></div>
          {isLoading ? <p className="state-message">Loading offerings...</p> : visibleOfferings.length === 0 ? <p className="state-message">No offerings match these filters.</p> : <div className="offering-list">{visibleOfferings.map((offering) => <button className={`offering-row ${selectedOffering?.id === offering.id ? 'selected' : ''}`} key={offering.id} onClick={() => setSelectedOffering(offering)} type="button"><span><strong>{offering.course.code}</strong><small>{offering.course.name}</small></span><span className={`publication ${offering.publicationStatus}`}>{offering.publicationStatus}</span></button>)}</div>}
        </section>

        <section className="detail-panel" aria-labelledby="offering-detail-title">
          {!selectedOffering ? <div className="empty-detail"><span className="empty-mark">--</span><h2>Select an offering</h2><p>Choose a course from the list to inspect its schedule and capacity.</p></div> : <>
            <div className="detail-header"><div><p className="eyebrow">Offering details</p><h2 id="offering-detail-title">{selectedOffering.course.code}</h2><p className="course-title">{selectedOffering.course.name}</p></div><div className="detail-actions"><span className={`publication large ${selectedOffering.publicationStatus}`}>{selectedOffering.publicationStatus}</span><button className="text-button" type="button" onClick={togglePublication}>{selectedOffering.publicationStatus === 'published' ? 'Unpublish offering' : 'Publish offering'}</button><button className="text-button" type="button" onClick={beginOfferingEdit}>Edit offering</button><button className="danger-button" type="button" onClick={removeOffering}>Delete offering</button></div></div>
            <div className="summary-grid"><SummaryItem label="Academic year" value={selectedOffering.academicYear} /><SummaryItem label="Term" value={selectedOffering.term} /><SummaryItem label="Major groups" value={selectedOffering.eligibleMajors.join(', ') || 'None'} /><SummaryItem label="Semester groups" value={selectedOffering.eligibleSemesters.join(', ') || 'None'} /><SummaryItem label="Instructor(s)" value={selectedOffering.assignedInstructors.join(', ') || 'Unassigned'} /><SummaryItem label="Prerequisites" value={selectedOffering.course.prerequisites.join(', ') || 'None'} /></div>
            {editingOffering && <form className="edit-panel" onSubmit={saveOffering}><div className="edit-panel-heading"><div><p className="eyebrow">Offering metadata</p><h3>Update details</h3></div><button className="quiet-button" type="button" onClick={() => setEditingOffering(false)}>Cancel</button></div><div className="edit-grid"><label>Academic year<input value={offeringForm.academicYear} onChange={(event) => setOfferingForm({ ...offeringForm, academicYear: event.target.value })} /></label><label>Term<input value={offeringForm.term} onChange={(event) => setOfferingForm({ ...offeringForm, term: event.target.value })} /></label><label>Publication<select value={offeringForm.publicationStatus} onChange={(event) => setOfferingForm({ ...offeringForm, publicationStatus: event.target.value })}><option value="published">Published</option><option value="unpublished">Unpublished</option></select></label><label>Instructor(s)<input value={offeringForm.assignedInstructors} onChange={(event) => setOfferingForm({ ...offeringForm, assignedInstructors: event.target.value })} /></label><label>Major groups<input value={offeringForm.eligibleMajors} onChange={(event) => setOfferingForm({ ...offeringForm, eligibleMajors: event.target.value })} /></label><label>Semester groups<input value={offeringForm.eligibleSemesters} onChange={(event) => setOfferingForm({ ...offeringForm, eligibleSemesters: event.target.value })} /></label></div><button className="save-button" type="submit">Save offering</button></form>}
            <div className="slot-heading"><div><p className="eyebrow">Weekly timetable</p><h3>Assigned groups</h3></div><span>{selectedOffering.slots.length} slots</span></div>
            <div className="slot-table-wrap"><table><thead><tr><th>Type</th><th>Group</th><th>Day</th><th>Time</th><th>Room</th><th>Capacity</th><th>Assigned</th><th>Remaining</th><th /></tr></thead><tbody>{selectedOffering.slots.map((slot, index) => <tr key={`${slot.type}-${slot.groupNumber}-${slot.day}`}><td><span className={`type-mark ${slot.type.toLowerCase()}`}>{slot.type}</span></td><td>G{slot.groupNumber}</td><td>{slot.day}</td><td>{slot.startTime} - {slot.endTime}</td><td>{slot.room}</td><td>{slot.maximumCapacity}</td><td>{slot.assignedStudentCount}</td><td className="remaining">{slot.maximumCapacity - slot.assignedStudentCount}</td><td><button className="row-edit" type="button" onClick={() => beginSlotEdit(slot, index)}>Edit</button><button className="row-delete" type="button" onClick={() => removeSlot(index)}>Delete</button></td></tr>)}</tbody></table></div>
            {slotForm && <form className="edit-panel" onSubmit={saveSlot}><div className="edit-panel-heading"><div><p className="eyebrow">{slotForm.type} group {slotForm.groupNumber}</p><h3>Update slot</h3></div><button className="quiet-button" type="button" onClick={() => setSlotForm(null)}>Cancel</button></div><div className="edit-grid"><label>Day<input value={slotForm.day} onChange={(event) => setSlotForm({ ...slotForm, day: event.target.value })} /></label><label>Start time<input type="time" value={slotForm.startTime} onChange={(event) => setSlotForm({ ...slotForm, startTime: event.target.value })} /></label><label>End time<input type="time" value={slotForm.endTime} onChange={(event) => setSlotForm({ ...slotForm, endTime: event.target.value })} /></label><label>Room<input value={slotForm.room} onChange={(event) => setSlotForm({ ...slotForm, room: event.target.value })} /></label><label>Maximum capacity<input min="0" type="number" value={slotForm.maximumCapacity} onChange={(event) => setSlotForm({ ...slotForm, maximumCapacity: event.target.value })} /></label></div><button className="save-button" type="submit">Save slot</button></form>}
            {actionMessage && <div className="success-message">{actionMessage}</div>}
            {selectedOffering.publicationStatus !== 'published' && <div className="warning">This offering is unpublished and cannot be used for scheduling.</div>}
          </>}
        </section>
      </div>}
    </main>
    </>
  )
}

function SummaryItem({ label, value }) {
  return <div className="summary-item"><span>{label}</span><strong>{value}</strong></div>
}

