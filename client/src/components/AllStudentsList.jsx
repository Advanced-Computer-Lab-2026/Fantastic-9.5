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
          {error} <button type="button" className="btn-ghost btn-sm" onClick={refresh}>Try again</button>
        </p>
      )}
      <div className="student-filters">
        <InstantSearch label="Search students" placeholder="ID, name or email"
          value={query} onChange={setQuery}
          summary={loading ? 'Loading students…' : searchSummary(query, results.length, students.length, STUDENT_NOUN)} />
      </div>
      <StudentResultsTable students={results} loading={loading} onOpenStudent={onOpenStudent}
        onRefresh={refresh} failed={Boolean(error)} filtered={Boolean(query.trim())} onClear={() => setQuery('')} />
    </>
  );
}
