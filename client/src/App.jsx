import { useEffect, useMemo, useState } from 'react'
import { fetchCourseOffering, fetchCourseOfferings } from './api/courseOfferingsApi'
import './App.css'

function App() {
  const [offerings, setOfferings] = useState([])
  const [selectedOffering, setSelectedOffering] = useState(null)
  const [academicYear, setAcademicYear] = useState('2026/2027')
  const [term, setTerm] = useState('Fall')
  const [status, setStatus] = useState('published')
  const [search, setSearch] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const selectedOfferingId = selectedOffering?.id

  useEffect(() => {
    let isCurrent = true
    const filters = { academicYear, term }
    if (status !== 'all') filters.publicationStatus = status

    fetchCourseOfferings(filters)
      .then((data) => {
        if (!isCurrent) return
        setOfferings(data)
        setSelectedOffering((current) => current && data.some((item) => item.id === current.id) ? current : data[0] || null)
      })
      .catch((requestError) => isCurrent && setError(requestError.message))
      .finally(() => isCurrent && setIsLoading(false))

    return () => { isCurrent = false }
  }, [academicYear, term, status])

  useEffect(() => {
    if (!selectedOfferingId) return undefined
    let isCurrent = true
    fetchCourseOffering(selectedOfferingId)
      .then((data) => isCurrent && setSelectedOffering(data))
      .catch((requestError) => isCurrent && setError(requestError.message))
    return () => { isCurrent = false }
  }, [selectedOfferingId])

  const visibleOfferings = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return offerings
    return offerings.filter(({ course }) => `${course.code} ${course.name}`.toLowerCase().includes(query))
  }, [offerings, search])

  return (
    <main className="admin-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">University Management System</p>
          <h1>Course offerings</h1>
        </div>
        <div className="admin-badge"><span className="status-dot" /> Administrator</div>
      </header>

      <section className="toolbar" aria-label="Course offering filters">
        <label>Academic year<select value={academicYear} onChange={(event) => setAcademicYear(event.target.value)}><option value="2026/2027">2026/2027</option><option value="2027/2028">2027/2028</option></select></label>
        <label>Term<select value={term} onChange={(event) => setTerm(event.target.value)}><option value="Fall">Fall</option><option value="Spring">Spring</option><option value="Winter">Winter</option></select></label>
        <label>Publication<select value={status} onChange={(event) => setStatus(event.target.value)}><option value="published">Published only</option><option value="unpublished">Unpublished only</option><option value="all">All statuses</option></select></label>
        <label className="search-field">Search course<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Code or title" /></label>
      </section>

      {error && <div className="alert" role="alert">{error}</div>}

      <div className="workspace-grid">
        <section className="list-panel" aria-labelledby="offering-list-title">
          <div className="panel-heading"><div><p className="eyebrow">{academicYear} / {term}</p><h2 id="offering-list-title">Available offerings</h2></div><span className="count-pill">{visibleOfferings.length}</span></div>
          {isLoading ? <p className="state-message">Loading offerings...</p> : visibleOfferings.length === 0 ? <p className="state-message">No offerings match these filters.</p> : <div className="offering-list">{visibleOfferings.map((offering) => <button className={`offering-row ${selectedOffering?.id === offering.id ? 'selected' : ''}`} key={offering.id} onClick={() => setSelectedOffering(offering)} type="button"><span><strong>{offering.course.code}</strong><small>{offering.course.name}</small></span><span className={`publication ${offering.publicationStatus}`}>{offering.publicationStatus}</span></button>)}</div>}
        </section>

        <section className="detail-panel" aria-labelledby="offering-detail-title">
          {!selectedOffering ? <div className="empty-detail"><span className="empty-mark">--</span><h2>Select an offering</h2><p>Choose a course from the list to inspect its schedule and capacity.</p></div> : <>
            <div className="detail-header"><div><p className="eyebrow">Offering details</p><h2 id="offering-detail-title">{selectedOffering.course.code}</h2><p className="course-title">{selectedOffering.course.name}</p></div><span className={`publication large ${selectedOffering.publicationStatus}`}>{selectedOffering.publicationStatus}</span></div>
            <div className="summary-grid"><SummaryItem label="Academic year" value={selectedOffering.academicYear} /><SummaryItem label="Term" value={selectedOffering.term} /><SummaryItem label="Major groups" value={selectedOffering.eligibleMajors.join(', ') || 'None'} /><SummaryItem label="Semester groups" value={selectedOffering.eligibleSemesters.join(', ') || 'None'} /><SummaryItem label="Instructor(s)" value={selectedOffering.assignedInstructors.join(', ') || 'Unassigned'} /><SummaryItem label="Prerequisites" value={selectedOffering.course.prerequisites.join(', ') || 'None'} /></div>
            <div className="slot-heading"><div><p className="eyebrow">Weekly timetable</p><h3>Assigned groups</h3></div><span>{selectedOffering.slots.length} slots</span></div>
            <div className="slot-table-wrap"><table><thead><tr><th>Type</th><th>Group</th><th>Day</th><th>Time</th><th>Room</th><th>Capacity</th><th>Assigned</th><th>Remaining</th></tr></thead><tbody>{selectedOffering.slots.map((slot) => <tr key={`${slot.type}-${slot.groupNumber}-${slot.day}`}><td><span className={`type-mark ${slot.type.toLowerCase()}`}>{slot.type}</span></td><td>G{slot.groupNumber}</td><td>{slot.day}</td><td>{slot.startTime} - {slot.endTime}</td><td>{slot.room}</td><td>{slot.maximumCapacity}</td><td>{slot.assignedStudentCount}</td><td className="remaining">{slot.maximumCapacity - slot.assignedStudentCount}</td></tr>)}</tbody></table></div>
            {selectedOffering.publicationStatus !== 'published' && <div className="warning">This offering is unpublished and cannot be used for scheduling.</div>}
          </>}
        </section>
      </div>
    </main>
  )
}

function SummaryItem({ label, value }) {
  return <div className="summary-item"><span>{label}</span><strong>{value}</strong></div>
}

export default App
