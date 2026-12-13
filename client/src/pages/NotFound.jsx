import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <section className="py-16 text-center">
      <h1 className="mb-2 text-3xl font-bold">Page not found</h1>
      <p className="mb-6 text-slate-500">The page you are looking for does not exist.</p>
      <Link to="/" className="text-emerald-700 underline">
        Back to dashboard
      </Link>
    </section>
  );
}
