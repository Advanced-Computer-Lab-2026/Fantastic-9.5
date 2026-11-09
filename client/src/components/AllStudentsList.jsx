import { useStudentDirectory } from '../hooks/useStudentDirectory.js';
import { useInstantSearch } from '../hooks/useInstantSearch.js';
import { searchSummary } from '../utils/search.js';
import { InstantSearch } from './InstantSearch.jsx';
import { StudentResultsTable } from './StudentResultsTable.jsx';

const STUDENT_NOUN = { singular: 'student', plural: 'students' };
const studentFields = (student) => [student.studentId, student.fullName, student.email];

// Every student the user may see. The box filters the loaded list on each typed letter.
export function AllStudentsList({ onOpenStudent }) {
  const { students, loading, error, refresh } = useStudentDirectory();
  const { query, setQuery, results } = useInstantSearch(students, studentFields);
  return (
    <>
      {error && (
        <p className="alert-error" role="alert">
          {error} <button type="button" className="btn-ghost" onClick={refresh}>Try again</button>
        </p>
      )}
      <section className="card instant-search-card" aria-label="Search all students">
        <InstantSearch label="Search students" placeholder="Student ID, name, or GUC email"
          value={query} onChange={setQuery}
          summary={loading ? 'Loading students…' : searchSummary(query, results.length, students.length, STUDENT_NOUN)} />
      </section>
      <StudentResultsTable students={results} loading={loading} onOpenStudent={onOpenStudent} />
    </>
  );
}
