import { Fragment, useEffect, useId, useMemo, useRef, useState } from 'react';
import { EmptyState } from './EmptyState.jsx';
import { Icon } from './Icon.jsx';
import { SectionTabs } from './SectionTabs.jsx';
import { Select } from './Select.jsx';
import { EMPTY_FILTERS } from '../hooks/useSeatOverviewState.js';
import { matchesSearch } from '../utils/search.js';
import { groupLabel, meetings } from '../utils/waitlistFormat.js';

// The current definition of a group that needs a coordinator: full, with graduation-priority students waiting.
const needsSeat = (row) => row.remainingCapacity === 0 && row.priorityWaiting > 0;

const TYPE_ORDER = ['lecture', 'tutorial', 'lab'];
const TYPE_HEADINGS = { lecture: 'Lectures', tutorial: 'Tutorials', lab: 'Labs' };
const NO_SEMESTER = 'none';
const selectingText = () => Boolean(window.getSelection?.()?.toString());

const groupHref = (row) => `#seatManagement/${encodeURIComponent(row.offeringId)}/${encodeURIComponent(row.slotId)}`;

const rowsOf = (offering) => offering.groups.map((group) => ({ ...group, offeringId: offering.offeringId,
  code: offering.code, name: offering.name }));

// The curriculum places this offering sits in under the chosen Major and Study semester filters.
function placements(offering, { major, semester }) {
  return (offering.curriculum ?? []).filter((entry) => (!major || entry.major === major)
    && (!semester || String(entry.semester) === String(semester)));
}

const groupNames = (offering) => offering.groups.map((group) => groupLabel(group.type, group.groupNumber));

// Offerings in the chosen Major and Study semester (the search is applied separately).
function inCurriculum(offerings, filters) {
  if (!filters.major && !filters.semester) return offerings;
  return offerings.filter((offering) => placements(offering, filters).length > 0);
}

// A search matches a course's code or name, or one of its group names ("CSEN 903 lab 01").
function visibleOfferings(offerings, filters) {
  return inCurriculum(offerings, filters).filter((offering) => matchesSearch(filters.query, offering.code, offering.name, groupNames(offering)));
}

// Subjects under each study semester. A course shared by several majors is listed once per semester it
// sits in; it is still one offering, so its groups and counts are never repeated. Courses with no
// curriculum on record go last, under "No study semester".
function bySemester(offerings, filters) {
  const map = new Map();
  for (const offering of offerings) {
    const keys = [...new Set(placements(offering, filters).map((entry) => entry.semester))];
    for (const key of keys.length ? keys : [NO_SEMESTER]) {
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(offering);
    }
  }
  return [...map.entries()]
    .sort(([a], [b]) => (a === NO_SEMESTER) - (b === NO_SEMESTER) || a - b)
    .map(([key, items]) => ({ key: String(key), label: key === NO_SEMESTER ? 'No study semester' : `Semester ${key}`, offerings: items }));
}

// "Semester 1 · CS, DMET" or "Semester 5 · DMET / Semester 7 · CS" for a course shared across majors.
function contextLine(offering) {
  const bySemesterNumber = new Map();
  for (const entry of offering.curriculum ?? []) {
    bySemesterNumber.set(entry.semester, [...(bySemesterNumber.get(entry.semester) ?? []), entry.major]);
  }
  if (!bySemesterNumber.size) return 'No study semester on record';
  return [...bySemesterNumber.entries()].sort(([a], [b]) => a - b)
    .map(([semester, majors]) => `Semester ${semester} · ${majors.sort().join(', ')}`).join(' / ');
}

function SearchBox({ value, onChange }) {
  return <label className="seat-search">
    <span className="visually-hidden">Search courses or groups</span>
    <Icon name="search" size={18} />
    <input className="form-input" type="search" value={value} placeholder="Search courses or groups" autoComplete="off" spellCheck="false"
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => { if (event.key === 'Escape' && value) onChange(''); }} />
  </label>;
}

// One filter as a row of radio chips: "All", then each value.
function ChoiceGroup({ legend, name, value, options, onChange }) {
  return <fieldset className="seat-choice"><legend>{legend}</legend>
    <div className="seat-choice-options">{options.map((option) => <label key={option.value} className="seat-choice-option">
      <input type="radio" name={name} value={option.value} checked={String(value) === option.value} onChange={() => onChange(option.value)} />
      <span>{option.label}</span>
    </label>)}</div>
  </fieldset>;
}

const activeFilters = (view) => [view.major && { key: 'major', label: `Major: ${view.major}` },
  view.semester && { key: 'semester', label: `Semester ${view.semester}` }].filter(Boolean);

// Major and Study semester in a small panel under a "Filter" button that shows how many are on.
function FilterMenu({ view, update, majors, semesters }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const buttonRef = useRef(null);
  const panelId = useId();
  const count = activeFilters(view).length;

  useEffect(() => {
    if (!open) return undefined;
    wrapRef.current?.querySelector('.seat-filter-panel input:checked')?.focus();
    const onDown = (event) => { if (!wrapRef.current?.contains(event.target)) setOpen(false); };
    window.addEventListener('pointerdown', onDown, true);
    return () => window.removeEventListener('pointerdown', onDown, true);
  }, [open]);

  function close() { setOpen(false); buttonRef.current?.focus(); }

  return <div className="seat-filter-menu" ref={wrapRef}
    onKeyDown={(event) => { if (event.key === 'Escape' && open) { event.preventDefault(); close(); } }}
    onBlur={(event) => { if (open && !wrapRef.current?.contains(event.relatedTarget)) setOpen(false); }}>
    <button ref={buttonRef} type="button" className={`seat-filter-button${count ? ' is-active' : ''}`}
      aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={() => setOpen(!open)}>
      <Icon name="filter" size={16} />Filter
      {count > 0 && <span className="seat-filter-count"><span className="visually-hidden">, </span>{count}<span className="visually-hidden"> active</span></span>}
    </button>
    {open && <div id={panelId} role="dialog" aria-label="Filters" className="seat-filter-panel">
      <ChoiceGroup legend="Major" name="seat-filter-major" value={view.major} onChange={(major) => update({ major })}
        options={[{ value: '', label: 'All' }, ...majors.map((major) => ({ value: major, label: major }))]} />
      <ChoiceGroup legend="Study semester" name="seat-filter-semester" value={view.semester} onChange={(semester) => update({ semester })}
        options={[{ value: '', label: 'All' }, ...semesters.map((value) => ({ value: String(value), label: String(value) }))]} />
      <div className="seat-filter-actions">
        <button type="button" className="link-button" disabled={!count} onClick={() => update({ major: '', semester: '' })}>Clear</button>
        <button type="button" className="btn-primary btn-sm" onClick={close}>Done</button>
      </div>
    </div>}
  </div>;
}

function ActiveFilterChips({ view, update }) {
  const chips = activeFilters(view);
  if (!chips.length) return null;
  return <div className="seat-chips">
    <ul className="filter-chips" aria-label="Active filters">{chips.map((chip) => <li key={chip.key}>
      <button type="button" className="filter-chip" aria-label={`Remove filter ${chip.label}`} onClick={() => update({ [chip.key]: '' })}>
        {chip.label}<Icon name="close" size={14} /></button>
    </li>)}</ul>
    {chips.length > 1 && <button type="button" className="link-button seat-clear-all" onClick={() => update({ major: '', semester: '' })}>Clear all</button>}
  </div>;
}

// Search on the left and filters on the right. "Needs a seat" keeps its filters in the Filter panel,
// with the active ones as removable chips; "All courses" shows them inline.
function Toolbar({ view, update, majors, semesters }) {
  const needs = view.tab === 'needs';
  return <>
    <div className="seat-filters">
      <SearchBox value={view.query} onChange={(query) => update({ query })} />
      <div className="seat-filters-end">{needs ? <FilterMenu view={view} update={update} majors={majors} semesters={semesters} /> : <>
        <div className="seat-filter">
          <span id="seat-major-label" className="seat-filter-label">Major:</span>
          <Select value={view.major} onChange={(major) => update({ major })} aria-labelledby="seat-major-label"
            options={[{ value: '', label: 'All majors' }, ...majors.map((major) => ({ value: major, label: major }))]} />
        </div>
        <div className="seat-filter">
          <span id="seat-semester-label" className="seat-filter-label">Study semester:</span>
          <Select value={view.semester} onChange={(semester) => update({ semester })} aria-labelledby="seat-semester-label"
            options={[{ value: '', label: 'All semesters' }, ...semesters.map((value) => ({ value: String(value), label: `Semester ${value}` }))]} />
        </div>
      </>}</div>
    </div>
    {needs && <ActiveFilterChips view={view} update={update} />}
  </>;
}

// The group's name is the row's link (to its own management page); the rest of the row opens it too.
function GroupLink({ row, onOpen, children }) {
  return <a href={groupHref(row)} className="link-button seat-group-link" data-slot={row.slotId}
    onClick={(event) => { event.stopPropagation(); onOpen(row, event); }}>
    {children}{needsSeat(row) && <span className="visually-hidden"> · needs a seat</span>}
  </a>;
}

function rowProps(row, onOpen) {
  return { className: `clickable-row${needsSeat(row) ? ' is-needs' : ''}`,
    onClick: () => { if (!selectingText()) onOpen(row); } };
}

const Priority = ({ count }) => (count > 0
  ? <span className="badge badge-butter seat-count-badge">{count}</span>
  : <span className="text-muted" aria-label="None">–</span>);

const Action = ({ row }) => (needsSeat(row)
  ? <span className="seat-review" aria-hidden="true">Review →</span>
  : <Icon name="chevronRight" size={18} className="seat-chevron" />);

function Meets({ row }) {
  const list = meetings(row);
  if (!list.length) return <span className="text-muted">No sessions</span>;
  return <span className="seat-meeting-list">{list.map((item) => <span key={item.key} className="seat-meeting">{item.time}
    {item.room !== '—' && <small> · {item.room}</small>}</span>)}</span>;
}

function GroupsTable({ offering, onOpen }) {
  const rows = rowsOf(offering);
  if (!rows.length) return <EmptyState title="No groups yet" />;
  const types = [...TYPE_ORDER.filter((type) => rows.some((row) => row.type === type)),
    ...new Set(rows.map((row) => row.type).filter((type) => !TYPE_ORDER.includes(type)))];
  return <div className="seat-table-frame"><table className="data-table seat-table">
    <thead><tr><th className="seat-col-group">Group</th><th className="seat-col-meets">Meets</th><th className="cell-num seat-col-num">Occupied</th><th className="cell-num seat-col-num">Waiting</th>
      <th className="cell-num seat-col-priority">Graduation priority</th><th className="seat-action-col"><span className="visually-hidden">Open</span></th></tr></thead>
    {types.map((type) => <tbody key={type}>
      <tr className="seat-type-row"><th colSpan={6} scope="colgroup">{TYPE_HEADINGS[type] ?? type}</th></tr>
      {rows.filter((row) => row.type === type).map((row) => <tr key={row.slotId} {...rowProps(row, onOpen)}>
        <td><GroupLink row={row} onOpen={onOpen}>{groupLabel(row.type, row.groupNumber)}</GroupLink></td>
        <td data-label="Meets" className="seat-meets"><Meets row={row} /></td>
        <td data-label="Occupied" className="cell-num">{row.assigned} / {row.capacity}</td>
        <td data-label="Waiting" className="cell-num">{row.waiting}</td>
        <td data-label="Graduation priority" className="cell-num"><Priority count={row.priorityWaiting} /></td>
        <td className="seat-action-col"><Action row={row} /></td>
      </tr>)}
    </tbody>)}
  </table></div>;
}

function NeedsList({ rows, total, filtering, onOpen, onBrowse, onClear }) {
  if (!rows.length) {
    return <EmptyState title="No groups need a seat" action={<div className="seat-empty-actions">
      <button type="button" className="btn-ghost btn-sm" onClick={onBrowse}>Browse all courses</button>
      {filtering && total > 0 && <button type="button" className="btn-ghost btn-sm" onClick={onClear}>Clear filters</button>}
    </div>} />;
  }
  return <div className="seat-table-frame is-full"><table className="data-table seat-table">
    <thead><tr><th>Course and group</th><th className="cell-num seat-col-num">Occupied</th><th className="cell-num seat-col-num">Waiting</th>
      <th className="cell-num seat-col-priority">Graduation priority</th><th className="seat-action-col"><span className="visually-hidden">Open</span></th></tr></thead>
    <tbody>{rows.map((row) => <tr key={row.slotId} {...rowProps(row, onOpen)}>
      <td><GroupLink row={row} onOpen={onOpen}>{row.code} · {groupLabel(row.type, row.groupNumber)}</GroupLink>
        <small className="seat-reasons">{row.name}</small></td>
      <td data-label="Occupied" className="cell-num">{row.assigned} / {row.capacity}</td>
      <td data-label="Waiting" className="cell-num">{row.waiting}</td>
      <td data-label="Graduation priority" className="cell-num"><Priority count={row.priorityWaiting} /></td>
      <td className="seat-action-col"><Action row={row} /></td>
    </tr>)}</tbody>
  </table></div>;
}

function SubjectNav({ semesters, view, selectedId, onToggle, onSelect, navRef }) {
  return <nav className="seat-subjects" aria-label="Subjects" ref={navRef}>
    <h2 className="seat-pane-title">Subjects</h2>
    <ul className="seat-semesters">{semesters.map((semester) => {
      const open = view.expanded.includes(semester.key);
      const listId = `seat-semester-${semester.key}`;
      return <li key={semester.key}>
        <button type="button" className="seat-semester" aria-expanded={open} aria-controls={listId} onClick={() => onToggle(semester.key)}>
          <Icon name="chevronRight" size={16} className="seat-semester-chevron" />
          <span>{semester.label}</span>
          <span className="seat-pill" aria-label={`${semester.offerings.length} subjects`}>{semester.offerings.length}</span>
        </button>
        {open && <ul id={listId} className="seat-subject-list">{semester.offerings.map((offering) => {
          const needing = offering.groups.filter(needsSeat).length;
          return <li key={offering.offeringId}>
            <button type="button" className="seat-subject" aria-current={offering.offeringId === selectedId ? 'true' : undefined}
              data-subject={offering.offeringId} onClick={() => onSelect(offering.offeringId)}>
              <span className="seat-subject-text"><strong>{offering.code}</strong><span>{offering.name}</span></span>
              {needing > 0 && <span className="badge badge-butter seat-count-badge"
                aria-label={`${needing} group${needing === 1 ? '' : 's'} need a seat`}>{needing}</span>}
            </button>
          </li>;
        })}</ul>}
      </li>;
    })}</ul>
  </nav>;
}

// Coordinators find a subject and open one of its groups; everything about the group's students,
// waitlist and history lives on the group's own page.
export function SeatOverview({ data, view, update, onOpen, navRef, actions }) {
  const filters = { query: view.query, major: view.major, semester: view.semester };
  const filtering = Boolean(filters.query.trim() || filters.major || filters.semester);
  const offerings = data.offerings;
  const shown = useMemo(() => visibleOfferings(offerings, filters), [offerings, filters.query, filters.major, filters.semester]); // eslint-disable-line react-hooks/exhaustive-deps
  const semesters = useMemo(() => bySemester(shown, filters), [shown, filters.major, filters.semester]); // eslint-disable-line react-hooks/exhaustive-deps
  const allNeeds = useMemo(() => offerings.flatMap(rowsOf).filter(needsSeat), [offerings]);
  const needs = useMemo(() => inCurriculum(offerings, filters).flatMap(rowsOf).filter(needsSeat)
    .filter((row) => matchesSearch(filters.query, row.code, row.name, groupLabel(row.type, row.groupNumber))),
  [offerings, filters.query, filters.major, filters.semester]); // eslint-disable-line react-hooks/exhaustive-deps
  const majors = useMemo(() => [...new Set(offerings.flatMap((item) => (item.curriculum ?? []).map((entry) => entry.major)))].sort(), [offerings]);
  const semesterOptions = useMemo(() => [...new Set(offerings.flatMap((item) => (item.curriculum ?? [])
    .filter((entry) => !view.major || entry.major === view.major).map((entry) => entry.semester)))].sort((a, b) => a - b), [offerings, view.major]);
  // When the filters hide the chosen subject, show the first one that matches instead of an empty pane.
  const selected = shown.find((offering) => offering.offeringId === view.subject) ?? semesters[0]?.offerings[0] ?? null;
  const opened = useRef(false);

  // First visit: choose the first subject and open its semester so the right pane is never blank.
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    if (view.subject && offerings.some((item) => item.offeringId === view.subject)) return;
    const first = semesters[0];
    if (first) update({ subject: first.offerings[0].offeringId, expanded: [...new Set([...view.expanded, first.key])] });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function changeFilters(patch) {
    update((current) => {
      const next = { ...current, ...patch };
      // Searching opens the semesters that hold a match, so results are visible straight away.
      if (patch.query?.trim()) {
        const keys = bySemester(visibleOfferings(offerings, next), next).map((semester) => semester.key);
        return { ...patch, expanded: [...new Set([...current.expanded, ...keys])] };
      }
      return patch;
    });
  }
  const toggle = (key) => update((current) => ({ expanded: current.expanded.includes(key)
    ? current.expanded.filter((item) => item !== key) : [...current.expanded, key] }));
  const clear = () => update(EMPTY_FILTERS);

  const tabs = [{ id: 'needs', label: <>Needs a seat <span className="tab-count">{needs.length}</span></> },
    { id: 'all', label: <>All courses <span className="tab-count">{shown.length}</span></> }];

  return <div className="seat-overview">
    <div className="seat-tabs-row">
      <SectionTabs tabs={tabs} active={view.tab} onChange={(tab) => update({ tab })} label="Seat management views" />
      {actions}
    </div>
    <Toolbar view={view} update={changeFilters} majors={majors} semesters={semesterOptions} />

    {view.tab === 'needs' && <NeedsList rows={needs} total={allNeeds.length} filtering={filtering} onOpen={onOpen}
      onBrowse={() => update({ tab: 'all', pane: 'subjects' })} onClear={clear} />}

    {view.tab === 'all' && (offerings.length === 0
      ? <EmptyState title="No courses are offered this term">Course offerings are set up by an Administrator.</EmptyState>
      : shown.length === 0
        ? <EmptyState title="No subject matches" action={<button type="button" className="btn-ghost btn-sm" onClick={clear}>Clear filters</button>} />
        : <div className={`seat-workspace${view.pane === 'groups' && selected ? ' is-showing-groups' : ''}`}>
          <SubjectNav semesters={semesters} view={view} selectedId={selected?.offeringId} navRef={navRef}
            onToggle={toggle} onSelect={(subject) => update({ subject, pane: 'groups' })} />
          <section className="seat-groups" aria-labelledby={selected ? 'seat-subject-title' : undefined} aria-label={selected ? undefined : 'Groups'}>
            {selected ? <Fragment>
              <button type="button" className="btn-ghost btn-sm seat-back" onClick={() => update({ pane: 'subjects' })}>
                <Icon name="back" size={16} />Subjects</button>
              <header className="seat-subject-head">
                <span className="seat-code">{selected.code}</span>
                <h2 id="seat-subject-title">{selected.name}</h2>
                <p>{contextLine(selected)}{!selected.isPublished && <span className="badge badge-cloud">Unpublished</span>}</p>
              </header>
              <h3 className="seat-pane-title">Groups</h3>
              <GroupsTable offering={selected} onOpen={onOpen} />
            </Fragment> : <EmptyState title="Choose a subject" />}
          </section>
        </div>)}
  </div>;
}
