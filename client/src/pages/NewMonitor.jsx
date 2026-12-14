import { Link, useNavigate } from 'react-router-dom';
import { createMonitor } from '../api/monitors.js';
import MonitorForm from '../components/MonitorForm.jsx';

export default function NewMonitor() {
  const navigate = useNavigate();

  const onSubmit = async (values) => {
    const monitor = await createMonitor(values);
    navigate(`/monitors/${monitor.id}`);
  };

  return (
    <section className="mx-auto max-w-3xl">
      <Link to="/" className="text-sm text-slate-500 hover:text-slate-800">
        ← Monitors
      </Link>
      <h1 className="mt-2 mb-6 text-2xl font-bold">Add a monitor</h1>
      <MonitorForm
        submitLabel="Create monitor"
        onSubmit={onSubmit}
        onCancel={() => navigate('/')}
      />
    </section>
  );
}
