import { Link, useNavigate, useParams } from 'react-router-dom';
import { getMonitor, updateMonitor } from '../api/monitors.js';
import MonitorForm from '../components/MonitorForm.jsx';
import { EMPTY_MONITOR } from '../components/monitorDefaults.js';
import { ErrorMessage, PageSpinner } from '../components/ui.jsx';
import { useFetch } from '../hooks/useFetch.js';

export default function EditMonitor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: monitor, error, loading, reload } = useFetch(() => getMonitor(id), id);

  const onSubmit = async (values) => {
    await updateMonitor(id, values);
    navigate(`/monitors/${id}`);
  };

  if (loading) return <PageSpinner />;
  if (error) return <ErrorMessage error={error} onRetry={error.status === 404 ? null : reload} />;

  // Only the fields the form edits, not status, owner, etc.
  const defaultValues = Object.fromEntries(
    Object.keys(EMPTY_MONITOR).map((key) => [key, monitor[key]]),
  );

  return (
    <section className="mx-auto max-w-3xl">
      <Link to={`/monitors/${id}`} className="text-sm text-slate-500 hover:text-slate-800">
        ← {monitor.name}
      </Link>
      <h1 className="mt-2 mb-6 text-2xl font-bold">Edit monitor</h1>
      <MonitorForm
        defaultValues={defaultValues}
        submitLabel="Save changes"
        onSubmit={onSubmit}
        onCancel={() => navigate(`/monitors/${id}`)}
      />
    </section>
  );
}
