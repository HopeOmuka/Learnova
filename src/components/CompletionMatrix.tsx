interface Student { id: number; name: string; }
interface Assignment { id: number; title: string; class_name: string; }
interface Cell { studentId: number; assignmentId: number; percent: number; status: 'submitted' | 'graded' | 'missing' | 'assigned'; }

interface Props {
  students: Student[];
  assignments: Assignment[];
  cells: Cell[];
}

function cellClass(cell?: Cell) {
  if (!cell) return 'matrix-empty';
  if (cell.status === 'graded') return 'matrix-graded';
  if (cell.status === 'submitted') return 'matrix-submitted';
  if (cell.status === 'missing') return 'matrix-missing';
  if (cell.percent >= 75) return 'matrix-good';
  if (cell.percent >= 40) return 'matrix-mid';
  if (cell.percent > 0) return 'matrix-low';
  return 'matrix-zero';
}

export function CompletionMatrix({ students, assignments, cells }: Props) {
  const byKey = new Map(cells.map((c) => [`${c.studentId}-${c.assignmentId}`, c]));
  if (students.length === 0 || assignments.length === 0) {
    return <div className="empty">Enroll students and post assignments to see the completion matrix.</div>;
  }
  return (
    <div className="table-wrap">
      <table className="matrix-table">
        <thead>
          <tr>
            <th className="matrix-sticky">Assignment</th>
            {students.map((s) => <th key={s.id} className="matrix-student">{s.name}</th>)}
          </tr>
        </thead>
        <tbody>
          {assignments.map((a) => (
            <tr key={a.id}>
              <td className="matrix-sticky">
                <strong>{a.title}</strong>
                <div className="muted small">{a.class_name}</div>
              </td>
              {students.map((s) => {
                const cell = byKey.get(`${s.id}-${a.id}`);
                return (
                  <td key={s.id} className={`matrix-cell ${cellClass(cell)}`} title={cell ? `${cell.percent}% · ${cell.status}` : 'No record'}>
                    {cell ? `${Math.round(cell.percent)}%` : '—'}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
