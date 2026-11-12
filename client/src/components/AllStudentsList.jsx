import { useStudentDirectory } from '../hooks/useStudentDirectory.js';
import { StudentResultsTable } from './StudentResultsTable.jsx';

// Every student the user may see, with no search or filters applied.
export function AllStudentsList({ onOpenStudent }) {
  const { students, loading, error, refresh } = useStudentDirectory();
  return (
    <>
      {error && (
        <p className="alert-error" role="alert">
          {error} <button type="button" className="btn-ghost" onClick={refresh}>Try again</button>
        </p>
      )}
      <StudentResultsTable students={students} loading={loading} onOpenStudent={onOpenStudent} />
    </>
  );
}
